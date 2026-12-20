/**
 * file_read: read any supported file by relative path. Text files support
 * line slicing (`lines: "50"` / `"10-30"` / `tail: "20"`); docx/pdf are parsed
 * to text, xlsx renders as a markdown table; images return a presentation hint.
 * Ported from packages/chat-list/tools/chat/file/file_read.
 * @module services/agent-loop/tools/file-read
 */

import fs from 'fs/promises';
import { registerTool } from '../registry';
import { formatFileSize, isImageFile, readFileAsText, validatePathSafe, findSimilarFiles } from './fs';

const MAX_READ_CHARS = 20000;

function truncate(text: string, maxChars = MAX_READ_CHARS): string {
  if (text.length <= maxChars) return text;
  const head = text.slice(0, Math.floor(maxChars * 0.7));
  const tail = text.slice(-Math.floor(maxChars * 0.3));
  const omitted = text.length - maxChars;
  return `${head}\n\n... [${omitted} chars truncated] ...\n\n${tail}`;
}

function sliceLines(text: string, range: string): string {
  const allLines = text.split('\n');
  const total = allLines.length;
  if (/^\d+$/.test(range)) {
    const n = parseInt(range, 10);
    const sliced = allLines.slice(0, n);
    return sliced.join('\n') + (n < total ? `\n\n> Lines 1-${n} of ${total}` : '');
  }
  const match = range.match(/^(\d+)?-(\d+)?$/);
  if (!match) return text;
  const start = match[1] ? parseInt(match[1], 10) : 1;
  const end = match[2] ? parseInt(match[2], 10) : total;
  const zStart = Math.max(0, start - 1);
  const zEnd = Math.min(total, end);
  const sliced = allLines.slice(zStart, zEnd);
  return sliced.join('\n') + `\n\n> Lines ${start}-${Math.min(end, total)} of ${total}`;
}

function sliceTail(text: string, n: number): string {
  const allLines = text.split('\n');
  const sliced = allLines.slice(-n);
  return `> Last ${Math.min(n, allLines.length)} of ${allLines.length} lines\n\n${sliced.join('\n')}`;
}

registerTool({
  definition: {
    name: 'file_read',
    description: `Read the content of a file by its path. Relative paths (no leading "/") resolve against the project directory first, falling back to the workspace root (~/.Sally) when not found. Absolute paths (starting with "/" or a drive letter) are real filesystem paths, used as-is. Supports text files, Excel (returns markdown table), Word docs and PDFs (parsed to text; PDF pages are separated by \`## [Page N]\` markers you can cite as \`[p.N](path#p=N)\`).
Use optional parameters to read specific sections: lines (first N lines, e.g. "50", or a range, e.g. "10-30"), tail (last N lines). Combine with file_map to locate sections of long documents.`,
    parameters: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'The file path. Relative without a leading "/" (e.g. "src/hello.py"): resolved against the project directory first, then the workspace root (~/.Sally). A path starting with "/" (e.g. "/Users/you/notes/a.md") is a real absolute filesystem path, used as-is.',
        },
        lines: {
          type: 'string',
          description: 'Optional. Read first N lines (e.g. "50") or a range (e.g. "10-30").',
        },
        tail: {
          type: 'string',
          description: 'Optional. Read last N lines (e.g. "20"). Takes precedence over lines.',
        },
        encoding: {
          type: 'string',
          description: 'Optional. Text file encoding override, when auto-detection is wrong or the content is known to be non-UTF-8. Supported: utf-8, utf-16le, utf-16be, gb18030 (also for gbk), big5, shift_jis, windows-1252. Use for Windows "ANSI" files, Excel CSV exports, or legacy logs. Text files are otherwise auto-detected (BOM, UTF-8, GBK/Big5/Shift-JIS fallback).',
        },
      },
      required: ['path'],
    },
  },
  mode: 'server',
  execute: async (args, signal) => {
    void signal;
    const relPath = String(args.path ?? '');
    const linesFlag = args.lines as string | undefined;
    const tailFlag = args.tail as string | undefined;
    const encodingFlag = args.encoding ? String(args.encoding) : undefined;
    if (!relPath) return 'Error: path is required';

    let absolutePath: string;
    try {
      absolutePath = validatePathSafe(relPath);
    } catch {
      return `Error: invalid path "${relPath}"`;
    }

    let stat;
    try {
      stat = await fs.stat(absolutePath);
    } catch {
      const suggestions = await findSimilarFiles(absolutePath);
      return `File not found: ${relPath}` + (suggestions ? `. Closest files: ${suggestions}` : '');
    }
    if (stat.isDirectory()) return `"${relPath}" is a directory. Use file_map to list contents.`;
    const fileName = relPath.split('/').pop() || relPath;
    if (isImageFile(fileName)) {
      return `**${fileName}** (${formatFileSize(stat.size)})\n\nThis is an image file. Use the analyze_image tool to understand its content; reference it as ![${fileName}](${relPath}) to show the user or insert it into a document as markdown.`;
    }

    let text: string;
    let decodeMeta: { detected?: string; byBom?: boolean } = {};
    try {
      text = await readFileAsText(
        absolutePath, fileName, undefined, 'markdown', encodingFlag, decodeMeta,
      );
    } catch (error: any) {
      return `Failed to read file: ${relPath} (${String(error?.message ?? error)})`;
    }

    // Surface the decode outcome so the model (and user) is never misled by a
    // silently mis-decoded file. Only non-plain-UTF-8 outcomes are noted: a
    // BOM was stripped, an explicit override ran, or a fallback chain engaged.
    let decodeNotice = '';
    if (decodeMeta?.detected && !(decodeMeta.detected === 'utf-8' && !decodeMeta.byBom)) {
      const how = decodeMeta.byBom ? 'BOM-detected' : 'auto-detected';
      decodeNotice = `> [file encoding: ${decodeMeta.detected} (${how}); pass encoding="..." if this looks wrong]\n\n`;
    }

    if (tailFlag) {
      const n = parseInt(tailFlag, 10);
      if (isNaN(n) || n <= 0) return 'tail requires a positive number';
      return `**${fileName}** (${formatFileSize(stat.size)})\n\n${decodeNotice}${sliceTail(text, n)}`;
    }
    if (linesFlag) {
      return `**${fileName}** (${formatFileSize(stat.size)})\n\n${decodeNotice}${sliceLines(text, linesFlag)}`;
    }
    return `**${fileName}** (${formatFileSize(stat.size)})\n\n${decodeNotice}${truncate(text)}`;
  },
});
