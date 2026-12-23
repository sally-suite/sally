/**
 * Shared filesystem helpers for server-side agent tools. Relative paths are
 * resolved against the run's project directory when one is set (falling back
 * to the Sally workspace root ~/.Sally), the same storage the sally-file
 * routes and the frontend Project Files panel operate on.
 * @module services/agent-loop/tools/fs
 */

import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import os from 'os';
import XLSX from 'xlsx';
import mammoth from 'mammoth';
import { convertBufferToMarkdown } from '../../../utils/word-to-markdown';
import { createImageStore } from '../../../utils/image-store';
import { decodeTextBuffer } from '../../../utils/text-decode';
import { getAgentPathSandbox, getAgentRunModel } from 'agent-loop-sandbox';
// pdfjs-dist is ESM-only while this project compiles to CommonJS, so it can
// only be imported dynamically through a Function wrapper.
const _esmImport = new Function('specifier', 'return import(specifier)') as (
  s: string,
) => Promise<any>;

export const SALLY_ROOT = path.join(os.homedir(), '.Sally');

const DEFAULT_LOOP_MODEL = process.env.AGENT_LOOP_MODEL || 'deepseek-chat';

function isWithinRoot(resolved: string, root: string): boolean {
  return resolved === root || resolved.startsWith(root + path.sep);
}

/** The current run's provider/model (falls back when called outside a run). */
export function getRunModel(): { provider?: string; model: string } {
  return getAgentRunModel(DEFAULT_LOOP_MODEL);
}

export function getProjectRoot(): string | null {
  try {
    return getAgentPathSandbox().getProjectRoot();
  } catch {
    return null;
  }
}

/** Extra writable roots for the current run (config.json extraWritableDirs); [] outside a run. */
export function getExtraWritableRoots(): string[] {
  try {
    return getAgentPathSandbox().getExtraWritableRoots();
  } catch {
    return [];
  }
}

/** Default working directory for shell commands: project dir when set, else the workspace root. */
export function getShellCwd(): string {
  try {
    return getAgentPathSandbox().getShellCwd();
  } catch {
    return SALLY_ROOT;
  }
}

/**
 * Validate and resolve a request path (desk semantics via agent-loop-sandbox).
 * Must run inside AgentLoop.run's runInAgentContext for per-run isolation.
 * Pass `{ write: true }` for tools that may CREATE files: relative paths then
 * always resolve into the project directory (no exists-on-project gating that
 * would silently push new files to the ~/.Sally workspace root).
 */
export function validatePathSafe(
  requestPath: string,
  options?: { write?: boolean }
): string {
  return getAgentPathSandbox().resolvePath(requestPath, options);
}

const IMAGE_SEARCH_MAX_DEPTH = 12;

/** Depth-first search for an exact basename under a directory (project file discovery). */
async function findFileByBasename(
  dir: string,
  basename: string,
  depth = 0,
): Promise<string | null> {
  if (depth > IMAGE_SEARCH_MAX_DEPTH) return null;
  let entries: import('fs').Dirent[];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return null;
  }
  for (const entry of entries) {
    if (entry.name === basename) {
      const hit = path.join(dir, entry.name);
      if (!entry.isDirectory()) return hit;
    }
  }
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const nested = await findFileByBasename(path.join(dir, entry.name), basename, depth + 1);
    if (nested) return nested;
  }
  return null;
}

/**
 * Resolve an image path for agent tools: same rules as file_read, then search the
 * current project tree (and ~/.Sally) by filename when the direct path is missing
 * (e.g. model passes only `photo.jpeg` while the file lives in a subdirectory).
 */
export async function resolveAgentImagePath(requestPath: string): Promise<string> {
  const normalized = String(requestPath || '').replace(/\\/g, '/').trim();
  if (!normalized) throw new Error('path is required');

  let absolutePath = '';
  try {
    absolutePath = validatePathSafe(normalized);
    await fs.access(absolutePath);
    const st = await fs.stat(absolutePath);
    if (!st.isFile()) throw new Error(`"${normalized}" is not a file`);
    return absolutePath;
  } catch {
    /* fall through to project search */
  }

  const basename = path.basename(normalized);
  const projectRoot = getProjectRoot();
  const roots = new Set<string>();
  if (projectRoot) roots.add(projectRoot);
  roots.add(SALLY_ROOT);

  for (const root of roots) {
    const hit = await findFileByBasename(root, basename);
    if (hit && isWithinRoot(hit, root)) return hit;
  }

  const probe = absolutePath || path.join(projectRoot || SALLY_ROOT, basename);
  const suggestions = await findSimilarFiles(probe);
  throw new Error(
    `File not found: ${normalized}` + (suggestions ? `. Closest: ${suggestions}` : ''),
  );
}

/**
 * Suggest existing files similar to a missing path: tokenize the requested
 * basename and match against directory listings of the requested directory
 * (and the project root, when set). Helps the model self-heal hallucinated
 * file names.
 */
export async function findSimilarFiles(missingAbsolutePath: string, limit = 5): Promise<string> {
  const base = path.basename(missingAbsolutePath);
  const dir = path.dirname(missingAbsolutePath);
  const tokens = new Set(
    (base.match(/[\p{L}\p{N}]+/gu) || []).map((t) => t.toLowerCase()).filter((t) => t.length >= 2)
  );
  if (tokens.size === 0) return '';
  const ext = path.extname(base).toLowerCase();

  const dirs = new Set<string>([dir]);
  const projectRoot = getProjectRoot();
  if (projectRoot) dirs.add(projectRoot);

  const candidates: { name: string; score: number }[] = [];
  for (const d of dirs) {
    let entries: string[];
    try {
      entries = await fs.readdir(d);
    } catch {
      continue;
    }
    for (const entry of entries) {
      const lower = entry.toLowerCase();
      let score = 0;
      for (const token of tokens) {
        if (lower.includes(token)) score += token.length;
      }
      if (path.extname(entry).toLowerCase() === ext) score += 1;
      if (score > 0) candidates.push({ name: entry, score });
    }
  }
  const seen = new Set<string>();
  const names = candidates
    .sort((a, b) => b.score - a.score)
    .filter((c) => (seen.has(c.name) ? false : (seen.add(c.name), true)))
    .slice(0, limit)
    .map((c) => c.name);
  return names.join(', ');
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
export function bufferToMarkdownTable(buffer: Buffer): string {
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

/** Standard fonts dir bundled with pdfjs-dist; missing it only causes extraction warnings, text results are unaffected. */
function getPdfStandardFontDataUrl(): string | undefined {
  try {
    return `file://${path.join(
      path.dirname(require.resolve('pdfjs-dist/package.json')),
      'standard_fonts',
    )}${path.sep}`;
  } catch {
    return undefined;
  }
}

/**
 * PDF → text with page markers (`## [Page N]`) so the model can cite pages
 * (message anchors like `[p.12](paper.pdf#p=12)` rely on them). Uses pdfjs-dist
 * directly: pdf-parse's runtime API is incompatible across versions (v1 is a
 * callable function, v2 the PDFParse class), which can break PDF reads
 * depending on how it is installed.
 */
async function readPdfTextWithPages(buffer: Buffer): Promise<string> {
  const pdfjsLib = await _esmImport('pdfjs-dist/legacy/build/pdf.mjs');
  const standardFontDataUrl = getPdfStandardFontDataUrl();
  const doc = await pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: false,
    ...(standardFontDataUrl ? { standardFontDataUrl } : {}),
  }).promise;
  try {
    const chunks: string[] = [];
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
      const page = await doc.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = (content.items as any[])
        .map((item) => `${item.str ?? ''}${item.hasEOL ? '\n' : ''}`)
        .join('');
      chunks.push(`## [Page ${pageNumber}]\n${text.trim()}`);
      page.cleanup?.();
    }
    return chunks.join('\n\n');
  } finally {
    await doc.destroy?.();
  }
}

/** pdf-parse v1 fallback parser (used only when pdfjs extraction fails). */
function getLegacyPdfParser(): ((input: Buffer) => Promise<{ text: string }>) | null {
  try {
    const mod = require('pdf-parse');
    if (typeof mod === 'function') return mod;
    if (typeof mod?.default === 'function') return mod.default;
  } catch {
    /* ignore */
  }
  return null;
}

/**
 * Read any supported file as text: docx via the frontend-ported OOXML→Markdown
 * converter (mammoth fallback), pdf via pdfjs-dist with `## [Page N]` markers,
 * xlsx
 * via xlsx (markdown table for display or tsv for structural maps), everything
 * else as detected-encoding text (BOM strip, strict UTF-8, then a CJK fallback
 * chain - see utils/text-decode). Line numbers of the returned text are what
 * file_map indexes and file_read `lines` slices refer to.
 */
export async function readFileAsText(
  absolutePath: string,
  fileName: string,
  mimeType?: string,
  excelFormat: 'markdown' | 'tsv' = 'markdown',
  encoding?: string,
  /** Optional out-param: filled with how the text content was decoded. */
  decodeMeta?: { detected?: string; byBom?: boolean },
): Promise<string> {
  const buffer = await fs.readFile(absolutePath);
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'docx' || mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    // Preferred path: OOXML -> Markdown converter ported from the frontend
    // (packages/chat-list/utils/word-to-latex.tsx). Supports OMML formulas as
    // $...$/$$...$$ LaTeX, headings, lists, tables, bold/italic, bookmarks.
    // Images are extracted (content-hash deduped) into a folder named after
    // the docx, and referenced by paths relative to the containing root
    // (project dir when applicable, else the workspace root) so the agent can
    // analyze them later. Falls back to mammoth plain text if conversion fails.
    try {
      const docDir = path.dirname(absolutePath);
      const baseName = fileName.replace(/\.[^.]+$/, '');
      const projectRoot = getProjectRoot();
      const workspaceRoot = getAgentPathSandbox().workspaceRoot;
      const docRoot = projectRoot && isWithinRoot(docDir, projectRoot) ? projectRoot : workspaceRoot;
      const imagesDir = path.join(docDir, baseName);
      const baseRelativeDir = path.relative(docRoot, imagesDir).split(path.sep).join('/');
      const imageStore = createImageStore(imagesDir, baseRelativeDir);
      const savedPaths = new Set<string>();

      const markdown = await convertBufferToMarkdown(buffer, {
        imageMode: 'base64',
        onProcessImage: async ({ base64, mimeType }) => {
          const raw = base64.includes(';base64,') ? base64.split(';base64,')[1] : base64;
          const imgBuffer = Buffer.from(raw, 'base64');
          const imgExt = mimeType.split('/')[1] || 'png';
          const saved = await imageStore.save(imgBuffer, imgExt);
          savedPaths.add(saved);
          return saved;
        },
      });
      if (markdown && markdown.trim()) {
        if (savedPaths.size > 0) {
          const plural = savedPaths.size > 1 ? 's' : '';
          return `${markdown}\n\n> Images extracted to: ${baseRelativeDir || '.'}/ (${savedPaths.size} file${plural}, deduplicated by content hash)`;
        }
        return markdown;
      }
    } catch (error: any) {
      console.warn('[fs] docx->markdown conversion failed, falling back to mammoth:', error?.message ?? error);
    }
    const result = await mammoth.extractRawText({ buffer });
    return result.value;
  }
  if (ext === 'pdf' || mimeType === 'application/pdf') {
    try {
      return await readPdfTextWithPages(buffer);
    } catch (error: any) {
      const legacy = getLegacyPdfParser();
      if (legacy) return (await legacy(buffer)).text;
      throw error;
    }
  }
  if (ext === 'xlsx' || ext === 'xls') {
    return excelFormat === 'markdown' ? bufferToMarkdownTable(buffer) : bufferToTsv(buffer);
  }
  const decoded = decodeTextBuffer(buffer, encoding);
  if (decodeMeta) {
    decodeMeta.detected = decoded.detected;
    decodeMeta.byBom = decoded.byBom;
  }
  return decoded.text;
}
