/**
 * ONLYOFFICE 菜单命令实现
 *
 * 对应 office-chat/src/doc-commands/index.tsx（Word），此处为 ONLYOFFICE 版。
 * 生成内容一律走 plan-insert 的 markdown→html→plan→callCommand 流水线（不依赖 PasteHtml），
 * 在 callCommand 里取当前段落、段后插入、光标移到新段落，供下一轮流式插入继续。
 */
import docApi from '@api/doc';
import api from '@api/index';
import { callMethod } from '../_share/add-on/doc-utils';
import { insertMarkdownAfterCursor } from '../_share/add-on/plan-insert';
import { PromptType, callPrompt } from 'chat-list/service/writing/util';
import { StreamingMarkdownProcessor, extractJsonDataFromMd } from 'chat-list/utils';
import { getCurrentModelConfig } from 'chat-list/local/local';
import { DEFAULT_MODEL } from 'chat-list/config/llm';

// ---- 防抖 + 执行状态（平移自 office 版）----
const STORAGE_KEYS = {
  IS_EXECUTING: 'only_addon_is_executing',
  LAST_EXECUTION_TIME: 'only_addon_last_execution_time',
  CURRENT_OPERATION: 'only_addon_current_operation',
};

const executionState = {
  debounceDelay: 3000,

  isExecuting(): boolean {
    try { return localStorage.getItem(STORAGE_KEYS.IS_EXECUTING) === 'true'; }
    catch (e) { return false; }
  },

  setExecuting(executing: boolean, operationName?: string): void {
    try {
      localStorage.setItem(STORAGE_KEYS.IS_EXECUTING, executing.toString());
      if (executing && operationName) localStorage.setItem(STORAGE_KEYS.CURRENT_OPERATION, operationName);
      else if (!executing) localStorage.removeItem(STORAGE_KEYS.CURRENT_OPERATION);
    } catch (e) { /* 忽略 */ }
  },

  getCurrentOperation(): string {
    try { return localStorage.getItem(STORAGE_KEYS.CURRENT_OPERATION) || 'unknown'; }
    catch (e) { return 'unknown'; }
  },

  getLastExecutionTime(): number {
    try { const s = localStorage.getItem(STORAGE_KEYS.LAST_EXECUTION_TIME); return s ? parseInt(s, 10) : 0; }
    catch (e) { return 0; }
  },

  setLastExecutionTime(time: number): void {
    try { localStorage.setItem(STORAGE_KEYS.LAST_EXECUTION_TIME, time.toString()); }
    catch (e) { /* 忽略 */ }
  },

  cleanupStaleExecution(): void {
    try {
      if (this.isExecuting() && Date.now() - this.getLastExecutionTime() > 5 * 60 * 1000) {
        this.setExecuting(false);
      }
    } catch (e) { /* 忽略 */ }
  },
};

function debounce(func: () => Promise<void>, actionName: string) {
  return async function (): Promise<void> {
    const now = Date.now();
    if (now - executionState.getLastExecutionTime() < executionState.debounceDelay) return;
    if (executionState.isExecuting()) {
      console.log(`[Sally] ${actionName} blocked - ${executionState.getCurrentOperation()} is executing`);
      return;
    }
    executionState.setExecuting(true, actionName);
    executionState.setLastExecutionTime(now);
    try {
      await func();
    } finally {
      executionState.setExecuting(false);
    }
  };
}

// ---- 状态提示（轻量，不写文档）----
function showStatus(message: string): void {
  try {
    (window as any).Asc.plugin.executeMethod('ShowTip', [{ text: message }]);
  } catch (e) {
    console.log('[Sally]', message);
  }
}

// ---- 生成并流式插入（markdown → html → plan → callCommand）----
async function generate(prompt: PromptType, opts: { replace?: boolean } = {}): Promise<void> {
  const text = await docApi.getSelectedText();
  if (!text) { showStatus('Please select text to process first'); return; }

  if (opts.replace) {
    try { await callMethod('RemoveSelectedContent', []); } catch (e) { /* 无选中时忽略 */ }
  }

  showStatus('Working...');
  const { apiKey } = await getCurrentModelConfig();
  const markdownProcessor = new StreamingMarkdownProcessor();

  await callPrompt(
    prompt,
    text,
    { model: apiKey ? undefined : DEFAULT_MODEL, stream: true },
    async (done, result) => {
      try {
        if (done) {
          const finalParagraphs = await markdownProcessor.finalize();
          for (const paragraph of finalParagraphs) {
            if (paragraph.trim()) await insertMarkdownAfterCursor(paragraph);
          }
          return;
        }
        if (result.delta?.content) {
          const { newParagraphs } = await markdownProcessor.processStream(result.delta.content);
          for (const paragraph of newParagraphs) {
            if (paragraph.trim()) await insertMarkdownAfterCursor(paragraph);
          }
        }
      } catch (e) {
        console.error('[commands] 流式插入失败:', e);
      }
    }
  );
}

// ---- 拼写检查 ----
async function spellCheck(): Promise<void> {
  const text = await docApi.getSelectedText();
  if (!text) { showStatus('Please select text to check first'); return; }
  showStatus('Checking spelling...');
  const { apiKey } = await getCurrentModelConfig();
  const result = await callPrompt('spell_check', text, {
    model: apiKey ? undefined : DEFAULT_MODEL,
    stream: false,
    temperature: 0.8,
  });
  if (result) {
    const parsed = extractJsonDataFromMd(result);
    const comments = parsed.comments || [];
    for (const c of comments) {
      if (!c.original || !c.corrected) continue;
      await docApi.replaceTextAndComment([{ oldText: c.original, newText: c.corrected, comment: `${c.original} → ${c.corrected}` }]);
    }
  }
  showStatus('Spell check completed!');
}

// ---- 语法检查 ----
async function grammarCheck(): Promise<void> {
  const text = await docApi.getSelectedText();
  if (!text) { showStatus('Please select text to check first'); return; }
  showStatus('Checking grammar...');
  const { apiKey } = await getCurrentModelConfig();
  const result = await callPrompt('spell_grammar', text, {
    model: apiKey ? undefined : DEFAULT_MODEL,
    stream: false,
    temperature: 0.8,
  });
  if (result) {
    const parsed = extractJsonDataFromMd(result);
    const comments = parsed.comments || [];
    for (const c of comments) {
      if (!c.original) continue;
      await docApi.replaceTextAndComment([{ oldText: c.original, newText: c.corrected || c.original, comment: c.suggestion || '' }]);
    }
  }
  showStatus('Grammar check completed!');
}

// ---- 删除全部批注 ----
async function removeAllComments(): Promise<void> {
  await docApi.deleteComments();
}

// ---- 添加引用（脚注）----
async function addCitation(): Promise<void> {
  const text = await docApi.getSelectedText();
  if (!text) { showStatus('Please select text to add citation to first'); return; }
  showStatus('Searching...');
  const { apiKey } = await getCurrentModelConfig();
  const result = await callPrompt('add_citation', text, {
    model: apiKey ? undefined : DEFAULT_MODEL,
    stream: false,
    temperature: 0.8,
  });
  if (result) {
    const footNote = extractJsonDataFromMd(result);
    const title = footNote.title;
    try {
      const papers = await api.searchScholar({ keyword: title });
      if (papers && papers.length > 0) {
        const paper = papers[0];
        footNote.url = paper.link || paper.pdfUrl;
      }
    } catch (e) { /* 检索失败不阻塞插入 */ }
    await docApi.insertFootnote(footNote);
  }
}

// ---- 帮助 ----
function help(): void {
  window.open('https://www.sally.bot/#contact', '_blank');
}

// ---- 菜单 id → 处理函数 ----
const handlers: Record<string, () => Promise<void>> = {
  'writing.expand': () => generate('make_longer', { replace: true }),
  'writing.continue': () => generate('contine_write'),
  'writing.paraphrase': () => generate('rephrase', { replace: true }),
  'writing.shorten': () => generate('make_shorter', { replace: true }),
  'writing.summarize': () => generate('summarize'),
  'writing.citation': addCitation,
  'review.spellCheck': spellCheck,
  'review.grammar': grammarCheck,
  'review.removeComments': removeAllComments,
  'transform.toTable': () => generate('convert_to_table'),
  'transform.toFlowchart': () => generate('convert_to_flowchart'),
  'transform.toList': () => generate('convert_to_list'),
  'transform.toEquation': () => generate('convert_to_equation'),
  help: async () => help(),
};

const debounced: Record<string, () => Promise<void>> = {};

/** 按菜单 id 分发（带防抖 + 执行中互斥）。 */
export async function runCommand(id: string): Promise<void> {
  executionState.cleanupStaleExecution();
  const fn = handlers[id];
  if (!fn) {
    console.warn('[Sally] no handler for menu id:', id);
    return;
  }
  if (!debounced[id]) debounced[id] = debounce(fn, id);
  await debounced[id]();
}

