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
// pdf-parse ships no type declarations; typed locally to avoid the debug-mode
// default-export quirk when required outside a module context.
const pdfParse: (buffer: Buffer) => Promise<{ text: string }> = require('pdf-parse');

export const SALLY_ROOT = path.join(os.homedir(), '.Sally');

/**
 * Per-run project directory (resolved server-side from projectId + user
 * email by routes/agent-loop). Relative paths prefer it; absolute paths
 * are used as-is per the general filesystem convention.
 */
let projectRoot: string | null = null;

/** Set (or clear with no argument) the run's project directory. */
export function setProjectRoot(root?: string | null): void {
  projectRoot = root && path.isAbsolute(root) ? path.resolve(root) : null;
}

/**
 * Per-run model context (provider/model chosen for the agent run), so tools
 * that need their own LLM call (e.g. analyze_image) reuse the same model
 * configuration chain as the loop itself.
 */
let runModel: { provider?: string; model: string } | null = null;

/** Set (or clear with no argument) the run's provider/model. */
export function setRunModel(provider?: string, model?: string): void {
  runModel = model ? { provider, model } : null;
}

/** The current run's provider/model (falls back to the loop's default model). */
export function getRunModel(): { provider?: string; model: string } {
  return runModel ?? { model: process.env.AGENT_LOOP_MODEL || 'deepseek-chat' };
}

export function getProjectRoot(): string | null {
  return projectRoot;
}

/** Default working directory for shell commands: project dir when set, else the workspace root. */
export function getShellCwd(): string {
  return projectRoot ?? SALLY_ROOT;
}

function isWithinRoot(resolved: string, root: string): boolean {
  return resolved === root || resolved.startsWith(root + path.sep);
}

/**
 * Validate and resolve a request path.
 *
 * Path semantics (general filesystem convention):
 * - Absolute paths (starting with "/" or a drive letter) are real filesystem
 *   paths and are used as-is.
 * - Relative paths (no leading "/") are resolved against the run's project
 *   directory when one is set, falling back to the Sally workspace root
 *   (~/.Sally) when the path does not exist in the project.
 */
export function validatePathSafe(requestPath: string): string {
  if (path.isAbsolute(requestPath)) {
    return path.resolve(requestPath);
  }
  const sanitized = String(requestPath || '');
  // Relative paths prefer the project directory when one is set for the run,
  // falling back to the workspace root only when the path does not exist in
  // the project. This makes ".", "src", "README.md" etc. resolve against the
  // user's project files instead of the Sally workspace (~/.Sally), whose
  // own entries (config, data, ...) would otherwise always shadow the
  // project when they share a name.
  if (projectRoot) {
    const projectPath = path.resolve(projectRoot, sanitized);
    if (isWithinRoot(projectPath, projectRoot) && fsSync.existsSync(projectPath)) {
      return projectPath;
    }
  }
  const workspacePath = path.resolve(SALLY_ROOT, sanitized);
  return workspacePath;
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

/**
 * Read any supported file as text: docx via the frontend-ported OOXML→Markdown
 * converter (mammoth fallback), pdf via pdf-parse, xlsx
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
      const docRoot = projectRoot && isWithinRoot(docDir, projectRoot) ? projectRoot : SALLY_ROOT;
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
    const parsed = await pdfParse(buffer);
    return parsed.text;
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
