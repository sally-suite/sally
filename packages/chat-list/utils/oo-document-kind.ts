/**
 * Sandbox / OnlyOffice file → chat-list docType (`doc` | `sheet` | `slide`).
 */

export type OoDocumentKind = 'doc' | 'sheet' | 'slide';

const DOC_EXT = new Set(['doc', 'docx', 'docm', 'dot', 'dotx', 'dotm', 'odt', 'rtf', 'txt']);
const SHEET_EXT = new Set(['xls', 'xlsx', 'xlsm', 'xlsb', 'ods', 'csv']);
const SLIDE_EXT = new Set(['ppt', 'pptx', 'pptm', 'pps', 'ppsx', 'odp']);

export function getOoDocumentKind(filePathOrName: string): OoDocumentKind {
  const name = filePathOrName.split('?')[0].split('/').pop() || filePathOrName;
  const ext = name.split('.').pop()?.toLowerCase() || '';
  if (SHEET_EXT.has(ext)) return 'sheet';
  if (SLIDE_EXT.has(ext)) return 'slide';
  return 'doc';
}

/** @deprecated Kind is already docType; kept for call sites migrating off word/cell. */
export function ooKindToDocType(kind: OoDocumentKind): OoDocumentKind {
  return kind;
}

/**
 * 支持文本选区（TextSelectionToolbar / 选区上下文组件）的 docType 集合 —— 唯一来源。
 * chat-render 的工具栏判断额外包含 'chat'，属其特例，由调用处自行叠加。
 */
export function isTextSelectionDocType(docType: string): boolean {
  return docType === 'doc' || docType === 'slide' || docType === 'side' || docType === 'email';
}
