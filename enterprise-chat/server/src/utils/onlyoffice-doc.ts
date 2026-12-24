import path from 'path';
import { createHash } from 'crypto';

const WORD_EXT = new Set([
  'doc', 'docx', 'docm', 'dot', 'dotx', 'dotm', 'odt', 'rtf', 'txt',
]);
const CELL_EXT = new Set([
  'xls', 'xlsx', 'xlsm', 'xlsb', 'ods', 'csv',
]);
const SLIDE_EXT = new Set([
  'ppt', 'pptx', 'pptm', 'pps', 'ppsx', 'odp',
]);

export function fileExtension(filePath: string): string {
  return path.basename(filePath).split('.').pop()?.toLowerCase() || '';
}

export function isOnlyOfficeEditable(filePath: string): boolean {
  const ext = fileExtension(filePath);
  return WORD_EXT.has(ext) || CELL_EXT.has(ext) || SLIDE_EXT.has(ext);
}

export function isHtmlWorkspaceFile(filePath: string): boolean {
  const ext = fileExtension(filePath);
  return ext === 'html' || ext === 'htm';
}

/** Office online editing or HTML preview via document share links. */
export function isDocumentShareable(filePath: string): boolean {
  return isOnlyOfficeEditable(filePath) || isHtmlWorkspaceFile(filePath);
}

/** App / chat-list docType from file path. */
export function documentDocType(filePath: string): 'doc' | 'sheet' | 'slide' {
  const ext = fileExtension(filePath);
  if (CELL_EXT.has(ext)) return 'sheet';
  if (SLIDE_EXT.has(ext)) return 'slide';
  return 'doc';
}

/** OnlyOffice DocsAPI `documentType` (not the same as app docType). */
export function onlyOfficeDocumentType(filePath: string): 'word' | 'cell' | 'slide' {
  const kind = documentDocType(filePath);
  if (kind === 'sheet') return 'cell';
  if (kind === 'slide') return 'slide';
  return 'word';
}

export function onlyOfficeMimeType(filePath: string): string {
  const ext = fileExtension(filePath);
  const map: Record<string, string> = {
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    docm: 'application/vnd.ms-word.document.macroEnabled.12',
    dot: 'application/msword',
    dotx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.template',
    odt: 'application/vnd.oasis.opendocument.text',
    rtf: 'application/rtf',
    txt: 'text/plain',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    xlsm: 'application/vnd.ms-excel.sheet.macroEnabled.12',
    xlsb: 'application/vnd.ms-excel.sheet.binary.macroEnabled.12',
    ods: 'application/vnd.oasis.opendocument.spreadsheet',
    csv: 'text/csv',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    pptm: 'application/vnd.ms-powerpoint.presentation.macroEnabled.12',
    pps: 'application/vnd.ms-powerpoint',
    ppsx: 'application/vnd.openxmlformats-officedocument.presentationml.slideshow',
    odp: 'application/vnd.oasis.opendocument.presentation',
  };
  return map[ext] || 'application/octet-stream';
}

export function buildDocumentKey(projectId: number, filePath: string, mtimeMs: number): string {
  return createHash('sha256')
    .update(`${projectId}:${filePath}:${mtimeMs}`)
    .digest('hex')
    .slice(0, 32);
}
