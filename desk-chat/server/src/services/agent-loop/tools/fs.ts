/**
 * Shared filesystem helpers for server-side agent tools. All tool paths are
 * relative to the Sally workspace root (~/.Sally), the same storage the
 * sally-file routes and the frontend Project Files panel operate on.
 * @module services/agent-loop/tools/fs
 */

import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import XLSX from 'xlsx';
import mammoth from 'mammoth';
// pdf-parse ships no type declarations; typed locally to avoid the debug-mode
// default-export quirk when required outside a module context.
const pdfParse: (buffer: Buffer) => Promise<{ text: string }> = require('pdf-parse');

export const SALLY_ROOT = path.join(os.homedir(), '.Sally');

/**
 * Validate that the resolved path is within the Sally root.
 * Prevents path traversal attacks (ported from routes/sally-file.ts).
 */
export function validatePathSafe(requestPath: string): string {
  if (path.isAbsolute(requestPath) && requestPath.startsWith(SALLY_ROOT)) {
    return requestPath;
  }
  const sanitized = String(requestPath || '').replace(/^\//, '');
  const resolved = path.resolve(SALLY_ROOT, sanitized);
  if (!resolved.startsWith(SALLY_ROOT)) {
    throw new Error('Path traversal detected');
  }
  return resolved;
}

export function formatFileSize(bytes: number): string {
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico']);

export function isImageFile(fileName: string): boolean {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  return IMAGE_EXTENSIONS.has(ext);
}

/** Convert an xlsx workbook's first sheet to a markdown table (first 50 rows). */
function bufferToMarkdownTable(buffer: Buffer): string {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) return '(empty workbook)';
  const data: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  const preview = data.slice(0, 51);
  if (!preview.length) return '(empty sheet)';
  const headers = preview[0] as any[];
  const rows = preview.slice(1);
  const headerRow = `| ${headers.join(' | ')} |`;
  const divider = `| ${headers.map(() => '---').join(' | ')} |`;
  const dataRows = rows.map((r: any[]) => `| ${r.join(' | ')} |`).join('\n');
  const sheetNames = workbook.SheetNames.join(', ');
  const totalRows = data.length - 1;
  const note = totalRows > 50
    ? `\n\n> Showing first 50 of ${totalRows} rows. Sheets: ${sheetNames}`
    : `\n\n> Sheets: ${sheetNames}`;
  return `${headerRow}\n${divider}\n${dataRows}${note}`;
}

/** Convert an xlsx workbook's first sheet to tab-separated text (structure map friendly). */
function bufferToTsv(buffer: Buffer): string {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) return '';
  const data: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  return data.map((r: any[]) => r.join('\t')).join('\n');
}

/**
 * Read any supported file as text: docx via mammoth, pdf via pdf-parse, xlsx
 * via xlsx (markdown table for display or tsv for structural maps), everything
 * else as utf-8. Line numbers of the returned text are what file_map indexes
 * and file_read `lines` slices refer to.
 */
export async function readFileAsText(
  absolutePath: string,
  fileName: string,
  mimeType?: string,
  excelFormat: 'markdown' | 'tsv' = 'markdown',
): Promise<string> {
  const buffer = await fs.readFile(absolutePath);
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'docx' || mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    const result = await mammoth.extractRawText({ buffer });
    return result.value;
  }
  if (ext === 'pdf' || mimeType === 'application/pdf') {
    const parsed = await pdfParse(buffer);
    return parsed.text;
  }
  if (ext === 'xlsx' || ext === 'xls') {
    return excelFormat === 'markdown' ? bufferToMarkdownTable(buffer) : bufferToTsv(buffer);
  }
  return buffer.toString('utf-8');
}
