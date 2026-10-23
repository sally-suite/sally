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
