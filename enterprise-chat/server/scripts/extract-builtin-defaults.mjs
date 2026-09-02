#!/usr/bin/env node
/**
 * extract-builtin-defaults.mjs
 *
 * 从客户端插件（packages/chat-list/plugins）中提取每个内置智能体的
 * 默认 instruction / introduce / tools，按 `type:action` 生成
 * src/constants/builtin-agent-defaults.ts，供企业端管理页预填默认值。
 *
 * 用法：
 *   node scripts/extract-builtin-defaults.mjs
 *
 * 客户端插件升级后重新执行本脚本即可同步默认提示词。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLUGINS_DIR = path.resolve(__dirname, '../../../packages/chat-list/plugins');
const OUT_FILE = path.resolve(__dirname, '../src/constants/builtin-agent-defaults.ts');

/**
 * 内置智能体清单（type + action → 插件 prompt 文件与默认 tools）。
 * instruction/introduce 路径相对于 packages/chat-list/plugins/。
 * tools 与各插件 index*.tsx 中的 `tools` 字段保持一致。
 */
const AGENTS = [
  // ── doc (Word) ─────────────────────────────────────────
  {
    type: 'doc', action: 'sally', name: 'Sally',
    description: 'Your AI Assistant, powered by GPT.',
    instruction: 'sally-doc/prompt/instruction.md',
    introduce: 'sally-doc/prompt/introduction.md',
    tools: ['get_document_map', 'read_document', 'insert_element', 'search', 'get_page_content', 'append_text_chunk', 'commit_text_insert', 'get_comments', 'reply_to_comments', 'delete_comments', 'code_interpreter', 'delete_element', 'replace_cell', 'apply_style', 'get_style', 'add_comment', 'replace_text', 'ensure_bookmark', 'add_cross_ref', 'insert_page_break', 'set_page_layout', 'create_slide', 'python_interpreter', 'insert_toc', 'analyze_image'],
  },
  {
    type: 'doc', action: 'vision', name: 'Vision',
    description: 'Extract information from images.',
    instruction: 'vision/prompts/instruction.md',
    introduce: 'vision/prompts/introduce.md',
    tools: [],
  },
  {
    type: 'doc', action: 'image', name: 'Generate Image',
    description: 'Generate image.',
    instruction: 'image/prompts/instruction.md',
    introduce: 'image/prompts/introduce.md',
    tools: ['search', 'insert_text'],
  },
  {
    type: 'doc', action: 'uml', name: 'Infographic',
    description: 'Create Infographic / UML Diagram.',
    instruction: 'infographic/prompts/instruction.md',
    tools: ['search', 'insert_text'],
  },
  {
    type: 'doc', action: 'ai-format', name: 'AI Format',
    description: 'Format the selected content.',
    instruction: 'ai-format/prompts/instruction.md',
    introduce: 'ai-format/prompts/introduce.md',
    tools: [],
  },
  {
    type: 'doc', action: 'python', name: 'Python',
    description: 'Python code interpreter.',
    instruction: 'python/promps/instruction.md',
    // tools 来自 python/index.word.tsx（Word 平台入口）
    tools: ['get_document_map', 'read_document', 'insert_element', 'search', 'get_page_content', 'append_text_chunk', 'commit_text_insert', 'get_comments', 'reply_to_comments', 'delete_comments', 'code_interpreter', 'delete_element', 'replace_cell', 'apply_style', 'get_style', 'add_comment', 'replace_text', 'ensure_bookmark', 'add_cross_ref', 'insert_page_break', 'set_page_layout', 'create_slide', 'python_interpreter', 'insert_toc'],
  },
  {
    type: 'doc', action: 'eric', name: 'Eric',
    description: 'Chat with Sally AI Founder.',
    instruction: 'eric/promps/instruction.md',
    introduce: 'eric/promps/introduction.md',
    tools: [],
  },

  // ── sheet (Excel) ──────────────────────────────────────
  {
    type: 'sheet', action: 'sally', name: 'Sally',
    description: 'Your AI Assistant, help you edit sheet, powered by GPT or Gemini.',
    instruction: 'sally-sheet/promps/instruction.md',
    introduce: 'sally-sheet/promps/introduce.md',
    tools: ['get_values_by_range', 'set_values_by_range', 'code_interpreter', 'create_pivot_table', 'create_pivot_chart', 'get_pivot_tables', 'search', 'get_page_content', 'python_interpreter', 'create_slide'],
  },
  {
    type: 'sheet', action: 'function', name: 'Generate Formula',
    description: 'Generate spreadsheet formula.',
    instruction: 'function/prompts/instruction.md',
    introduce: 'function/prompts/introduce.md',
    tools: [],
  },
  {
    type: 'sheet', action: 'coder', name: 'Coder',
    description: 'Code generation and execution.',
    instruction: 'coder/promps/instruction.excel.md',
    introduce: 'coder/promps/introduce.md',
    tools: ['code_interpreter'],
  },
  {
    type: 'sheet', action: 'python', name: 'Python',
    description: 'Python code interpreter.',
    instruction: 'python/promps/instruction.excel.md',
    tools: ['python_interpreter', 'get_values_by_range', 'set_values_by_range', 'create_slide'],
  },
  {
    type: 'sheet', action: 'vision', name: 'Vision',
    description: 'Extract information from images.',
    instruction: 'vision/prompts/instruction.md',
    introduce: 'vision/prompts/introduce.md',
    tools: [],
  },
  {
    type: 'sheet', action: 'translate', name: 'Translate',
    description: 'Translate content.',
    instruction: 'translate-v2/prompts/instruction.md',
    introduce: 'translate-v2/prompts/introduce.md',
    tools: ['translate_sheet'],
  },
  {
    type: 'sheet', action: 'eric', name: 'Eric',
    description: 'Chat with Sally AI Founder.',
    instruction: 'eric/promps/instruction.md',
    introduce: 'eric/promps/introduction.md',
    tools: [],
  },

  // ── slide (PPT) ────────────────────────────────────────
  {
    type: 'slide', action: 'sally', name: 'Sally',
    description: 'Your AI Assistant, powered by GPT or Gemini.',
    instruction: 'sally-slide/prompt/instruction.md',
    introduce: 'sally-slide/prompt/introduction.md',
    tools: ['search', 'get_page_content', 'get_selected_slides', 'create_slide', 'generate_speaker_notes', 'open_drawio'],
  },
  {
    type: 'slide', action: 'uml', name: 'Infographic',
    description: 'Create Infographic / UML Diagram.',
    instruction: 'infographic/prompts/instruction.md',
    tools: ['search', 'insert_text'],
  },
  {
    type: 'slide', action: 'vision', name: 'Vision',
    description: 'Extract information from images.',
    instruction: 'vision/prompts/instruction.md',
    introduce: 'vision/prompts/introduce.md',
    tools: [],
  },
  {
    type: 'slide', action: 'image', name: 'Generate Image',
    description: 'Generate image.',
    instruction: 'image/prompts/instruction.md',
    introduce: 'image/prompts/introduce.md',
    tools: [],
  },
  {
    type: 'slide', action: 'python', name: 'Python',
    description: 'Python code interpreter.',
    instruction: 'python/promps/instruction.md',
    // tools 来自 python/index.ppt.tsx（PPT 平台入口）
    tools: ['python_interpreter', 'create_slide', 'edit_slide'],
  },
  {
    type: 'slide', action: 'plot', name: 'Research Plots',
    description: 'Research plots generation.',
    instruction: 'plot/promps/instruction.md',
    // tools 来自 plot/index.slide.tsx（PPT 平台入口）
    tools: ['pip_install', 'python_interpreter', 'create_slide'],
  },
  {
    type: 'slide', action: 'eric', name: 'Eric',
    description: 'Chat with Sally AI Founder.',
    instruction: 'eric/promps/instruction.md',
    introduce: 'eric/promps/introduction.md',
    tools: [],
  },

  // ── email (Outlook) ────────────────────────────────────
  {
    type: 'email', action: 'email', name: 'Sally',
    description: 'Your AI Assistant, powered by GPT or Gemini.',
    instruction: 'sally-email-v2/prompt/instruction.md',
    tools: ['read_email_content', 'write_email', 'send_email', 'read_attachments', 'get_recent_email_history', 'create_todo_task', 'get_todo_tasks', 'update_todo_task', 'delete_todo_task', 'get_calendar_events', 'create_calendar_event', 'update_calendar_event', 'delete_calendar_event', 'create_mail_folder', 'move_email', 'get_mail_folders', 'search_email', 'search', 'create_slide'],
  },
  {
    type: 'email', action: 'email-read', name: 'Sally (Read)',
    description: 'Your AI Assistant, powered by GPT or Gemini.',
    instruction: 'sally-email-read-v2/prompt/instruction.md',
    tools: ['read_email_content', 'send_email', 'get_recent_email_history', 'read_attachments', 'create_todo_task', 'get_todo_tasks', 'update_todo_task', 'delete_todo_task', 'get_calendar_events', 'create_calendar_event', 'update_calendar_event', 'delete_calendar_event', 'create_mail_folder', 'move_email', 'get_mail_folders', 'search_email', 'search', 'create_slide'],
  },
  {
    type: 'email', action: 'eric', name: 'Eric',
    description: 'Chat with Sally AI Founder.',
    instruction: 'eric/promps/instruction.md',
    introduce: 'eric/promps/introduction.md',
    tools: [],
  },
];

function readPrompt(rel) {
  const file = path.join(PLUGINS_DIR, rel);
  if (!fs.existsSync(file)) {
    console.warn(`[warn] missing prompt file: ${rel}`);
    return null;
  }
  return fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n').trim();
}

const entries = [];
for (const agent of AGENTS) {
  const instruction = readPrompt(agent.instruction);
  const introduce = agent.introduce ? readPrompt(agent.introduce) : null;
  if (instruction == null) {
    console.warn(`[warn] skip ${agent.type}:${agent.action} (no instruction)`);
    continue;
  }
  entries.push({ key: `${agent.type}:${agent.action}`, agent, instruction, introduce });
}

const header = `/**
 * Built-in agent defaults（内置智能体默认提示词）
 *
 * 本文件由 scripts/extract-builtin-defaults.mjs 从客户端插件
 * （packages/chat-list/plugins/*）中自动提取生成，请勿手工编辑。
 * 客户端插件提示词更新后，重新执行：
 *   node scripts/extract-builtin-defaults.mjs
 *
 * key 为 \`type:action\`，与 agents 表中内置覆盖行 (is_builtin=true) 的
 * type+action 一一对应。
 */

export interface BuiltinAgentDefault {
  action: string;
  type: string;
  name: string;
  description: string;
  /** 客户端插件中的默认 System Prompt（instruction.md 全文） */
  instruction: string;
  /** 客户端插件中的默认欢迎语（introduce/introduction.md 全文），可能为 null */
  introduce: string | null;
  /** 客户端插件中的默认工具列表 */
  tools: string[];
}

export const BUILTIN_AGENT_DEFAULTS: Record<string, BuiltinAgentDefault> = {`;

const body = entries.map(({ key, agent, instruction, introduce }) => [
  `  // ${agent.type} / ${agent.action}（${agent.name}）— 源: packages/chat-list/plugins/${agent.instruction}`,
  `  '${key}': {`,
  `    action: ${JSON.stringify(agent.action)},`,
  `    type: ${JSON.stringify(agent.type)},`,
  `    name: ${JSON.stringify(agent.name)},`,
  `    description: ${JSON.stringify(agent.description)},`,
  `    instruction: ${JSON.stringify(instruction)},`,
  `    introduce: ${introduce == null ? 'null' : JSON.stringify(introduce)},`,
  `    tools: ${JSON.stringify(agent.tools)},`,
  `  },`,
].join('\n')).join('\n');

const out = `${header}\n${body}};\n`;

fs.writeFileSync(OUT_FILE, out, 'utf8');
console.log(`[ok] generated ${OUT_FILE}`);
console.log(`[ok] ${entries.length} agents extracted:`);
for (const { key, instruction } of entries) {
  console.log(`     ${key.padEnd(20)} instruction ${(instruction.length / 1024).toFixed(1)}KB`);
}

