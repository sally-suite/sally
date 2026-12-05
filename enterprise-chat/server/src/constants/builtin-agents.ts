/**
 * Built-in agent catalog (for the enterprise admin "内置智能体定制" feature).
 *
 * Mirrors the built-in plugins shipped in the client bundle
 * (`packages/chat-list/plugins/<docType>.tsx`). Admins override these agents'
 * *data* fields (name / avatar / description / introduce / instruction / tools)
 * by writing a row into the `agents` table with `is_builtin = true` and
 * matching `action` + `type` (docType). The client fetches these overrides at
 * runtime via `GET/POST /agent/builtin_configs` and merges them onto the
 * built-in plugin instances (preserving behavior code). If no override exists,
 * the built-in defaults (md files bundled in the client) are used unchanged.
 *
 * NOTE: `action` is the plugin identifier used for matching — e.g. the
 * "Infographic" agent's plugin `action` is actually `'uml'`, not
 * `'infographic'`.
 */
export interface BuiltinAgentMeta {
  action: string;
  type: string;
  name: string;
  description: string;
  /** default tool registry names for this built-in agent */
  tools: string[];
}

export const BUILTIN_AGENT_CATALOG: BuiltinAgentMeta[] = [
  // ── doc (Word) ─────────────────────────────────────────
  {
    action: 'sally',
    type: 'doc',
    name: 'Sally',
    description: 'Your AI Assistant, powered by GPT.',
    tools: [
      'get_document_map', 'read_document', 'insert_element', 'search',
      'get_page_content', 'append_text_chunk', 'commit_text_insert',
      'get_comments', 'reply_to_comments', 'delete_comments', 'code_interpreter',
      'delete_element', 'replace_cell', 'apply_style', 'get_style', 'add_comment',
      'replace_text', 'ensure_bookmark', 'add_cross_ref', 'insert_page_break',
      'set_page_layout', 'create_slide', 'python_interpreter', 'insert_toc',
      'analyze_image',
    ],
  },
  // { action: 'vision', type: 'doc', name: 'Vision', description: 'Extract information from images.', tools: [] },
  // { action: 'image', type: 'doc', name: 'Generate Image', description: 'Generate image.', tools: ['search', 'insert_text'] },
  { action: 'uml', type: 'doc', name: 'Infographic', description: 'Create Infographic / UML Diagram.', tools: ['search', 'insert_text'] },
  // { action: 'ai-format', type: 'doc', name: 'AI Format', description: 'Format the selected content.', tools: [] },
  { action: 'python', type: 'doc', name: 'Python', description: 'Python code interpreter.', tools: [] },
  // { action: 'eric', type: 'doc', name: 'Eric', description: 'Chat with Sally AI Founder.', tools: [] },

  // ── sheet (Excel) ──────────────────────────────────────
  { action: 'sally', type: 'sheet', name: 'Sally', description: 'Your AI Assistant, powered by GPT.', tools: [] },
  // { action: 'function', type: 'sheet', name: 'Generate Formula', description: 'Generate spreadsheet formula.', tools: [] },
  // { action: 'coder', type: 'sheet', name: 'Coder', description: 'Code generation and execution.', tools: [] },
  { action: 'python', type: 'sheet', name: 'Python', description: 'Python code interpreter.', tools: [] },
  // { action: 'vision', type: 'sheet', name: 'Vision', description: 'Extract information from images.', tools: [] },
  // { action: 'translate', type: 'sheet', name: 'Translate', description: 'Translate content.', tools: [] },
  // { action: 'eric', type: 'sheet', name: 'Eric', description: 'Chat with Sally AI Founder.', tools: [] },

  // ── slide (PPT) ────────────────────────────────────────
  { action: 'sally', type: 'slide', name: 'Sally', description: 'Your AI Assistant, powered by GPT.', tools: [] },
  // { action: 'vision', type: 'slide', name: 'Vision', description: 'Extract information from images.', tools: [] },
  // { action: 'image', type: 'slide', name: 'Generate Image', description: 'Generate image.', tools: [] },
  { action: 'uml', type: 'slide', name: 'Infographic', description: 'Create Infographic / UML Diagram.', tools: [] },
  { action: 'python', type: 'slide', name: 'Python', description: 'Python code interpreter.', tools: [] },
  { action: 'plot', type: 'slide', name: 'Research Plots', description: 'Research plots generation.', tools: [] },
  // { action: 'eric', type: 'slide', name: 'Eric', description: 'Chat with Sally AI Founder.', tools: [] },


  // ── side (side panel) ──────────────────────────────────
  { action: 'sally', type: 'side', name: 'Sally', description: 'Your AI Assistant, powered by GPT.', tools: [] },
  { action: 'latex', type: 'side', name: 'LaTeX', description: 'LaTeX equations.', tools: [] },
  // { action: 'vision', type: 'side', name: 'Vision', description: 'Extract information from images.', tools: [] },
  // { action: 'image', type: 'side', name: 'Generate Image', description: 'Generate image.', tools: [] },
  // { action: 'eric', type: 'side', name: 'Eric', description: 'Chat with Sally AI Founder.', tools: [] },

  // ── email (Outlook) ────────────────────────────────────
  { action: 'email', type: 'email', name: 'Sally', description: 'Your AI Assistant, powered by GPT.', tools: [] },
  { action: 'email-read', type: 'email', name: 'Sally (Read)', description: 'Your AI Assistant, powered by GPT.', tools: [] },
  // { action: 'eric', type: 'email', name: 'Eric', description: 'Chat with Sally AI Founder.', tools: [] },


  // ── note ───────────────────────────────────────────────
  { action: 'sally', type: 'note', name: 'Sally', description: 'Your AI Assistant, powered by GPT.', tools: [] },
  // { action: 'eric', type: 'note', name: 'Eric', description: 'Chat with Sally AI Founder.', tools: [] },
];

export function getBuiltinCatalog(type?: string): BuiltinAgentMeta[] {
  if (!type) return BUILTIN_AGENT_CATALOG;
  return BUILTIN_AGENT_CATALOG.filter((item) => item.type === type);
}
