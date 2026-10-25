const WORD_EXT = new Set([
  'doc', 'docx', 'docm', 'dot', 'dotx', 'dotm', 'odt', 'rtf',
]);
const CELL_EXT = new Set([
  'xls', 'xlsx', 'xlsm', 'xlsb', 'ods', 'csv',
]);
const SLIDE_EXT = new Set([
  'ppt', 'pptx', 'pptm', 'pps', 'ppsx', 'odp',
]);

export function getFileExtension(fileName: string): string {
  return fileName.split('.').pop()?.toLowerCase() || '';
}

export function isOnlyOfficeEditablePath(filePathOrName: string): boolean {
  const clean = filePathOrName.split('?')[0];
  const name = clean.split('/').pop() || clean;
  const ext = getFileExtension(name);
  return WORD_EXT.has(ext) || CELL_EXT.has(ext) || SLIDE_EXT.has(ext);
}

export function isHtmlWorkspacePath(filePathOrName: string): boolean {
  const clean = filePathOrName.split('?')[0];
  const name = clean.split('/').pop() || clean;
  const ext = getFileExtension(name);
  return ext === 'html' || ext === 'htm';
}

/** Matches server `isDocumentShareable` (OO + HTML). */
export function isDocumentShareablePath(filePathOrName: string): boolean {
  return isOnlyOfficeEditablePath(filePathOrName) || isHtmlWorkspacePath(filePathOrName);
}

/** Active project id; `0` is valid (enterprise default project). */
export function getCurrentProjectId(): number {
  const saved = localStorage.getItem('current_project');
  if (!saved) return 0;
  try {
    const project = JSON.parse(saved) as { id?: number };
    const id = project?.id;
    return typeof id === 'number' && Number.isFinite(id) ? id : 0;
  } catch {
    return 0;
  }
}
