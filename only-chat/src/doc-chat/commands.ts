/**
 * ONLYOFFICE 菜单命令实现
 *
 * 对应 office-chat/src/doc-commands/index.tsx（Word），此处为 ONLYOFFICE 版。
 * 生成内容一律走 plan-insert 的 markdown→html→plan→callCommand 流水线（不依赖 PasteHtml），
 * 在 callCommand 里取当前段落、段后插入、光标移到新段落，供下一轮流式插入继续。
 */
import docApi from '@api/doc';
import api from '@api/index';
import { callMethod, runCommand as runEditorCommand, setScope } from 'onlyoffice-add-on/doc-utils';
import { insertMarkdownAfterCursor } from 'onlyoffice-add-on/plan-insert';
import { PromptType, callPrompt } from 'chat-list/service/writing/util';
import { StreamingMarkdownProcessor, extractJsonDataFromMd, sleep, uuid } from 'chat-list/utils';
import { getCurrentModelConfig } from 'chat-list/local/local';
import i18n from 'chat-list/locales/i18n';
import { DEFAULT_MODEL } from 'chat-list/config/llm';
import { IChatBody } from 'chat-list/types/chat';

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

/**
 * 无条件清空执行状态（插件初始化时调用）。
 *
 * 背景：IS_EXECUTING 等状态存于 localStorage，会跨插件刷新/会话持久。若在某操作进行中刷新插件，
 * debounce 的 finally { setExecuting(false) } 不会执行，导致 IS_EXECUTING 残留为 'true'，
 * 使后续所有操作被误判为"正在执行"而拦截（cleanupStaleExecution 仅在超过 5 分钟时才清理）。
 * 插件（重新）加载即视为无执行中任务，故这里无条件清除（对齐 office 版 clearExecutionState）。
 */
export function resetExecutionState(): void {
  try {
    localStorage.removeItem(STORAGE_KEYS.IS_EXECUTING);
    localStorage.removeItem(STORAGE_KEYS.LAST_EXECUTION_TIME);
    localStorage.removeItem(STORAGE_KEYS.CURRENT_OPERATION);
  } catch (e) { /* 忽略 */ }
}

function debounce(func: () => Promise<void>, actionName: string) {
  return async function (): Promise<void> {
    const now = Date.now();
    if (now - executionState.getLastExecutionTime() < executionState.debounceDelay) return;
    if (executionState.isExecuting()) {
      console.log(`[Sally] ${actionName} blocked - ${executionState.getCurrentOperation()} is executing`);
      showStatus(i18n.t('doc:operation_in_progress'));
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

// ---- 需要先选中文本才能执行的操作（写作/审阅检查/文本转换）----
// review.removeComments（删除全部批注）、help 等不依赖选区，不在集合内。
const REQUIRES_SELECTION = new Set<string>([
  'writing.expand',
  'writing.continue',
  'writing.paraphrase',
  'writing.shorten',
  'writing.summarize',
  'review.spellCheck',
  'review.grammar',
  'transform.toTable',
  'transform.toFlowchart',
  'transform.toList',
  'transform.toEquation',
]);

/** 与 index.tsx 相同的 URL 换算（把当前文件名替换为目标 html）。 */
function getPluginPageUrl(name: string): string {
  const location = window.location;
  const start = location.pathname.lastIndexOf('/') + 1;
  const file = location.pathname.slice(start);
  return location.href.replace(file, name);
}

/**
 * 未选中文本时的提示：弹出一个居中模态子窗口（复用 index.html，以 alert 模式渲染，
 * 见 index.tsx 的 isAlertMode / renderAlertDialog），必须点击"知道了"才会关闭。
 * PluginWindow 不可用时降级为轻量 tip 提示。
 */
export async function showSelectTextAlert(): Promise<void> {
  const Asc: any = (window as any).Asc;
  const message = i18n.t('doc:please_select_text');
  try {
    if (!Asc || typeof Asc.PluginWindow !== 'function') {
      throw new Error('[Sally] window.Asc.PluginWindow 不可用');
    }
    new Asc.PluginWindow().show({
      url: `${getPluginPageUrl('alert.html')}&sallyAlert=${encodeURIComponent(message)}`,
      description: i18n.t('doc:notice'),
      type: 'window', // 居中弹窗（区别于 panelRight）
      size: [343, 122], // 小尺寸提示框
      buttons: [{ text: i18n.t('doc:ok'), primary: true }], // 使用外框自带按钮
      isVisual: true,
      isModal: true, // 模态，必须确认后才能继续操作
      isActivated: true,
      EditorsSupport: ['word', 'cell', 'slide'],
    });
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error('[Sally] showSelectTextAlert fallback to tip:', e);
    showStatus(message);
  }
}

// ---- 状态提示（轻量，不写文档）----
function showStatus(message: string): void {
  try {
    (window as any).Asc.plugin.executeMethod('ShowTip', [{ text: message }]);
  } catch (e) {
    console.log('[Sally]', message);
  }
}

// ---- 持久化状态提示（参考 office showExecutionStatus）----
// 在文档中插入一段提示文本，流式生成期间始终显示在已插入内容之后，操作成功后删除。
// 用不可见（零宽）字符拼接唯一标记来定位提示段落，跨 callCommand 也能可靠清理，且用户不可见。
const INVISIBLE_MARKER_CHARS = ['\u2063', '\u2060', '\u200B', '\u200C', '\u200D'];

/** 生成一段纯不可见字符的唯一标记（用于在文档中定位提示段落，不会显示出来）。 */
function createInvisibleMarker(): string {
  let marker = '';
  for (let i = 0; i < 12; i++) {
    marker += INVISIBLE_MARKER_CHARS[Math.floor(Math.random() * INVISIBLE_MARKER_CHARS.length)];
  }
  return marker;
}

let statusMarker: string | null = null;

/** 获取选中内容首段在正文顶层中的索引（替换场景删除前定位"删除点"用）。
 *  删除选择内容后，以该索引为锚点插入 Working，即可让插入点落在被删内容原位置，
 *  避免删除后残留的选区范围把插入点带到下一段后面。 */
async function getFirstSelectedIndex(): Promise<number> {
  return await runEditorCommand(() => {
    const doc = Api.GetDocument();
    try {
      const range = doc.GetRangeBySelect && doc.GetRangeBySelect();
      const paras = range && range.GetAllParagraphs && range.GetAllParagraphs();
      const first = paras && paras.length > 0 ? paras[0] : null;
      if (first && typeof first.GetPosInParent === 'function') {
        const pos = first.GetPosInParent();
        if (typeof pos === 'number' && isFinite(pos) && pos >= 0) return pos;
      }
    } catch (e) { /* 忽略 */ }
    // 兜底：当前段落索引
    const cur = doc.GetCurrentParagraph();
    if (!cur) return 0;
    try {
      const pos = cur.GetPosInParent();
      if (typeof pos === 'number' && isFinite(pos) && pos >= 0) return pos;
    } catch (e) { /* 忽略 */ }
    try {
      const n = doc.GetElementsCount();
      for (let i = 0; i < n; i++) {
        try { if (doc.GetElement(i) === cur) return i; } catch (e) { /* 忽略 */ }
      }
    } catch (e) { /* 忽略 */ }
    return 0;
  });
}

/** 在文档中插入持久提示段落。Working 即"插入点"：非替换时先把光标移到选区末尾再插到该段之后
 *  （全文选中即文档最末尾）；替换时按调用方给出的锚点放置。随后流式正文落在 Working 之前，直到结束。 */
async function showDocumentStatus(message: string, fixedAnchor: number | null = null): Promise<void> {
  await removeDocumentStatus(); // 清理可能的残留
  statusMarker = createInvisibleMarker();
  setScope({ text: message || '', marker: statusMarker, fixedAnchor: fixedAnchor ?? null });
  await runEditorCommand(() => {
    const doc = Api.GetDocument();
    const p = Api.CreateParagraph();
    p.AddText(Asc.scope.text + Asc.scope.marker);

    // 替换场景：调用方已给出插入锚点（删除后的"删除点"），直接把 Working 放到该处，
    // 不依赖 MoveCursorToPos，避免删除后已失效的选区范围把插入点带到下一段。
    if (typeof Asc.scope.fixedAnchor === 'number' && Asc.scope.fixedAnchor >= 0) {
      const a = Asc.scope.fixedAnchor;
      try {
        doc.AddElement(a, p); // a < 元素数 → 中间插入；a === 元素数 → 追加到末尾
      } catch (e) { doc.InsertContent([p]); }
      // 聚焦到 Working（替换场景流式用显式锚点插入，不依赖光标，Select 不影响插入位置）
      try { p.Select(); } catch (e) { /* 忽略 */ }
      return;
    }

    // 非替换：把光标移到"选区末尾"，使下方 GetCurrentParagraph 定位到选区末尾段落（全文即文档末段）。
    // Working 即插入点；随后流式正文基于光标插入，落在 Working 之前。
    try {
      const range = doc.GetRangeBySelect && doc.GetRangeBySelect();
      if (range && typeof range.MoveCursorToPos === 'function' && typeof range.GetEndPos === 'function') {
        const endPos = range.GetEndPos();
        if (typeof endPos === 'number' && isFinite(endPos) && endPos >= 0) {
          range.MoveCursorToPos(endPos); // 同时移除选区，光标停在选区末尾
        }
      }
    } catch (e) { /* 无法定位选区末尾时保持当前光标 */ }

    // 插到当前段落之后（若上面移动成功，当前段落即选区末尾段落）
    const cur = doc.GetCurrentParagraph();
    if (!cur) { doc.InsertContent([p]); return; }
    let ti = -1;
    try {
      const pos = cur.GetPosInParent();
      if (typeof pos === 'number' && isFinite(pos) && pos >= 0) ti = pos;
    } catch (e) { ti = -1; }
    if (ti < 0) {
      try {
        const n = doc.GetElementsCount();
        for (let i = 0; i < n; i++) {
          try { if (doc.GetElement(i) === cur) { ti = i; break; } } catch (e) { /* 忽略 */ }
        }
      } catch (e) { /* 忽略 */ }
    }
    if (ti < 0) { doc.InsertContent([p]); return; }
    doc.AddElement(ti + 1, p);
  });
}

/** 删除持久提示段落（按唯一标记定位顶层段落后 RemoveElement）。 */
async function removeDocumentStatus(): Promise<void> {
  const marker = statusMarker;
  statusMarker = null;
  if (!marker) return;
  setScope({ marker });
  await runEditorCommand(() => {
    const doc = Api.GetDocument();
    const n = doc.GetElementsCount();
    for (let i = n - 1; i >= 0; i--) {
      let el: any = null;
      try { el = doc.GetElement(i); } catch (e) { continue; }
      if (!el) continue;
      let text = '';
      try { text = String((el.GetText && el.GetText()) || ''); } catch (e) { text = ''; }
      if (text.indexOf(Asc.scope.marker) !== -1) {
        try { doc.RemoveElement(i); } catch (e) { /* 忽略 */ }
        break;
      }
    }
  });
}

/**
 * 完成状态：在生成内容末尾之后插入一段完成提示，并将该状态段落设为焦点（光标选中），
 * 3 秒后自动移除。
 * @param message 提示文本
 * @param atIndex 顶层插入索引（生成内容末尾之后）；为空时退化为插入到当前光标段落之后
 */
async function showDoneStatus(message: string, atIndex?: number | null): Promise<void> {
  await removeDocumentStatus(); // 先清理可能残留的提示
  statusMarker = createInvisibleMarker();
  setScope({ text: message || 'Done!', marker: statusMarker, atIndex: atIndex ?? null });
  await runEditorCommand(() => {
    const doc = Api.GetDocument();
    const p = Api.CreateParagraph();
    p.AddText(Asc.scope.text + Asc.scope.marker);
    const idx = Asc.scope.atIndex;
    if (typeof idx === 'number' && idx >= 0) {
      // 有明确锚点：插到生成内容末尾之后
      doc.AddElement(idx, p);
    } else {
      // 无锚点：退化为插到当前光标段落之后
      const cur = doc.GetCurrentParagraph();
      if (!cur) { doc.InsertContent([p]); }
      else {
        let ti = -1;
        try {
          const pos = cur.GetPosInParent();
          if (typeof pos === 'number' && isFinite(pos) && pos >= 0) ti = pos;
        } catch (e) { ti = -1; }
        if (ti < 0) {
          try {
            const n = doc.GetElementsCount();
            for (let i = 0; i < n; i++) {
              try { if (doc.GetElement(i) === cur) { ti = i; break; } } catch (e) { /* 忽略 */ }
            }
          } catch (e) { /* 忽略 */ }
        }
        if (ti < 0) { doc.InsertContent([p]); }
        else { doc.AddElement(ti + 1, p); }
      }
    }
    // 将该状态段落设为焦点
    try { p.Select(); } catch (e) { /* 忽略 */ }
  });
  // 2 秒后自动消失
  await sleep(2000);
  await removeDocumentStatus();
}

// ---- 会话追踪：非聊天操作每次执行生成一个 sessionId，随模型调用上报 ----
// 服务端 session_llm_calls 按 sessionId 分组，sessions 表里也会惰性创建一条
// agent=source 的轻量记录，后台会话日志即可看到该操作。
const opOptions = (id: string): Partial<IChatBody> => ({
  sessionId: uuid(),
  source: id,
});

// ---- 生成并流式插入（markdown → html → plan → callCommand）----
async function generate(prompt: PromptType, opts: { replace?: boolean; source?: string } = {}): Promise<void> {
  const text = await docApi.getSelectedText();
  if (!text) { showStatus('Please select text to process first'); return; }

  // 流式插入的显式锚点（顶层索引），由 insertMarkdownAfterCursor 逐块返回，
  // 保证每块都插到上一块末尾之后（含表格块，不依赖光标）。
  let insertAnchor: number | null = null;

  if (opts.replace) {
    // 替换场景：先记录选中内容首段的顶层索引（删除点），删除选择内容后把 Working 放到该处，
    // 再以该索引为流式锚点，使生成的正文落在 Working 之前（即被删内容的原位置）。
    const selStart = await getFirstSelectedIndex();
    try { await callMethod('RemoveSelectedContent', []); } catch (e) { /* 无选中时忽略 */ }
    await showDocumentStatus('Working...', selStart);
    insertAnchor = selStart;
  } else {
    await showDocumentStatus('Working...');
  }

  const markdownProcessor = new StreamingMarkdownProcessor();

  try {
    await callPrompt(
      prompt,
      text,
      {
        stream: true,
        ...opOptions(opts.source || prompt)
      },
      async (done, result) => {
        try {
          if (done) {
            const finalParagraphs = await markdownProcessor.finalize();
            console.log('[commands] 流结束, finalize 段落数:', finalParagraphs.length);
            finalParagraphs.forEach((paragraph, i) => {
              console.log(`[commands] 最终段落[${i}] (len=${paragraph.length}):`, JSON.stringify(paragraph));
            });
            for (const paragraph of finalParagraphs) {
              if (paragraph.trim()) insertAnchor = await insertMarkdownAfterCursor(paragraph, insertAnchor);
            }
            return;
          }
          if (result.delta?.content) {
            console.log('[commands] delta 原始片段:', JSON.stringify(result.delta.content));
            const { newParagraphs, remainingBuffer } = await markdownProcessor.processStream(result.delta.content);
            console.log('[commands] 当前缓冲区(未完成段落):', JSON.stringify(remainingBuffer));
            console.log('[commands] 本次新增段落数:', newParagraphs.length, '累计已插入锚点:', insertAnchor);
            newParagraphs.forEach((paragraph, i) => {
              console.log(`[commands] 新段落[${i}] (len=${paragraph.length}):`, JSON.stringify(paragraph));
            });
            for (const paragraph of newParagraphs) {
              if (paragraph.trim()) insertAnchor = await insertMarkdownAfterCursor(paragraph, insertAnchor);
            }
          }
        } catch (e) {
          console.error('[commands] 流式插入失败:', e);
        }
      }
    );
  } finally {
    // 成功或失败都清理，避免残留提示
    await removeDocumentStatus();
  }
  // 完成后在生成内容末尾之后显示完成状态（设为焦点，3 秒后自动消失）
  await showDoneStatus('Done!', insertAnchor);
}

// ---- 拼写检查 ----
async function spellCheck(): Promise<void> {
  const text = await docApi.getSelectedText();
  if (!text) { showStatus('Please select text to check first'); return; }
  await showDocumentStatus('Checking spelling...');
  const { apiKey } = await getCurrentModelConfig();
  try {
    const result = await callPrompt('spell_check', text, {
      stream: false,
      ...opOptions('review.spellCheck'),
    });
    if (result) {
      const parsed = extractJsonDataFromMd(result);
      const comments = parsed.comments || [];
      for (const c of comments) {
        if (!c.original || !c.corrected) continue;
        await docApi.replaceTextAndComment([{ oldText: c.original, newText: c.corrected, comment: `${c.original} → ${c.corrected}` }]);
      }
    }
  } finally {
    await removeDocumentStatus();
  }
  await showDoneStatus('Spell check done!');
}

// ---- 语法检查 ----
async function grammarCheck(): Promise<void> {
  const text = await docApi.getSelectedText();
  if (!text) { showStatus('Please select text to check first'); return; }
  await showDocumentStatus('Checking grammar...');
  const { apiKey } = await getCurrentModelConfig();
  try {
    const result = await callPrompt('spell_grammar', text, {
      stream: false,
      ...opOptions('review.grammar'),
    });
    if (result) {
      const parsed = extractJsonDataFromMd(result);
      const comments = parsed.comments || [];
      for (const c of comments) {
        if (!c.original) continue;
        await docApi.replaceTextAndComment([{ oldText: c.original, newText: c.corrected || c.original, comment: c.suggestion || '' }]);
      }
    }
  } finally {
    await removeDocumentStatus();
  }
  await showDoneStatus('Grammar check done!');
}

// ---- 删除全部批注 ----
async function removeAllComments(): Promise<void> {
  await docApi.deleteComments();
}

// ---- 添加引用（脚注）----
async function addCitation(): Promise<void> {
  const text = await docApi.getSelectedText();
  if (!text) { showStatus('Please select text to add citation to first'); return; }
  await showDocumentStatus('Searching...');
  const { apiKey } = await getCurrentModelConfig();
  try {
    const result = await callPrompt('add_citation', text, {
      stream: false,
      ...opOptions('writing.citation'),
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
  } finally {
    await removeDocumentStatus();
  }
}

// ---- 帮助 ----
function help(): void {
  window.open('https://www.sally.bot/#contact', '_blank');
}

// ---- 菜单 id → 处理函数 ----
const handlers: Record<string, () => Promise<void>> = {
  'writing.expand': () => generate('make_longer', { replace: true, source: 'writing.expand' }),
  'writing.continue': () => generate('contine_write', { source: 'writing.continue' }),
  'writing.paraphrase': () => generate('rephrase', { replace: true, source: 'writing.paraphrase' }),
  'writing.shorten': () => generate('make_shorter', { replace: true, source: 'writing.shorten' }),
  'writing.summarize': () => generate('summarize', { source: 'writing.summarize' }),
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

/** 按菜单 id 分发（带防抖 + 执行中互斥）。
 *  需要选区的操作在入口统一前置校验：未选中文字时弹模态提示，不再进入具体 handler。 */
export async function runCommand(id: string): Promise<void> {
  executionState.cleanupStaleExecution();
  const fn = handlers[id];
  if (!fn) {
    console.warn('[Sally] no handler for menu id:', id);
    return;
  }
  if (REQUIRES_SELECTION.has(id)) {
    const text = await docApi.getSelectedText();
    if (!text || !text.trim()) {
      await showSelectTextAlert();
      return;
    }
  }
  if (!debounced[id]) debounced[id] = debounce(fn, id);
  await debounced[id]();
}

