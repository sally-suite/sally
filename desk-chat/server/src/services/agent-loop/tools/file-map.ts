/**
 * file_map: structural overview of a directory (tree + cross-file keyword
 * locations) or a single file (stats, headings, code definitions, line
 * samples, keyword locations) so long documents can be read section by section
 * with file_read's `lines` parameter.
 * Ported from packages/chat-list/tools/chat/file/file_map.
 * @module services/agent-loop/tools/file-map
 */

import fs from 'fs/promises';
import path from 'path';
import { registerTool } from '../registry';
import { SALLY_ROOT, formatFileSize, getProjectRoot, readFileAsText, validatePathSafe } from './fs';

const DEFAULT_SAMPLE_INTERVAL = 100;

const TEXT_EXTENSIONS = new Set([
  'txt', 'md', 'csv', 'json', 'xml', 'html', 'htm', 'yml', 'yaml',
  'js', 'ts', 'jsx', 'tsx', 'py', 'rb', 'go', 'rs', 'java', 'c', 'cpp',
  'h', 'hpp', 'css', 'scss', 'less', 'sql', 'sh', 'bash', 'zsh', 'toml',
  'ini', 'cfg', 'env', 'gitignore', 'log', 'svg',
]);

const CODE_EXTENSIONS = new Set(['js', 'ts', 'jsx', 'tsx', 'py', 'go', 'rs', 'java', 'rb']);

function isReadableFile(fileName: string): boolean {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  return TEXT_EXTENSIONS.has(ext) || ['docx', 'pdf', 'xlsx', 'xls'].includes(ext);
}

interface FileEntry { name: string; path: string; isDirectory: boolean; size?: number }

async function readDirFlat(dir: string): Promise<FileEntry[]> {
  // Display paths must be relative to the same base validatePathSafe resolves
  // against (project dir when set, else the workspace root), so paths the
  // model copies into follow-up tool calls resolve back to the same files.
  const basePath = getProjectRoot() ?? SALLY_ROOT;
  const items = await fs.readdir(dir, { withFileTypes: true });
  const entries: FileEntry[] = [];
  for (const item of items) {
    const entry: FileEntry = {
      name: item.name,
      path: path.relative(basePath, path.join(dir, item.name)),
      isDirectory: item.isDirectory(),
    };
    if (!item.isDirectory()) {
      try {
        const stat = await fs.stat(path.join(dir, item.name));
        entry.size = stat.size;
      } catch { /* ignore */ }
    }
    entries.push(entry);
  }
  return entries;
}

function formatDirTree(entries: FileEntry[], basePath: string): string {
  if (entries.length === 0) return '(empty directory)';
  const dirs = entries.filter((e) => e.isDirectory);
  const files = entries.filter((e) => !e.isDirectory);
  const lines: string[] = [basePath || '/'];
  const all = [...dirs, ...files];
  all.forEach((entry, i) => {
    const prefix = i === all.length - 1 ? '└── ' : '├── ';
    const display = entry.isDirectory ? `${entry.path}/` : entry.path;
    const size = entry.size && !entry.isDirectory ? ` (${formatFileSize(entry.size)})` : '';
    lines.push(`${prefix}${display}${size}`);
  });
  lines.push(`\n${dirs.length} directories, ${files.length} files`);
  return lines.join('\n');
}

interface DocMap {
  stats: { total_lines: number; total_chars: number; estimated_tokens: number };
  headings: { level: number; text: string; line_number: number }[];
  codeDefs: { type: string; name: string; line_number: number }[];
  samples: { line_number: number; preview: string }[];
  keywordLocations: Record<string, { line_number: number; context: string }[]>;
}

function generateDocMap(text: string, fileName: string, keywords: string[], interval: number): DocMap {
  const lines = text.split('\n');
  const stats = {
    total_lines: lines.length,
    total_chars: text.length,
    estimated_tokens: Math.ceil(text.length / 4),
  };

  const headings: DocMap['headings'] = [];
  const codeDefs: DocMap['codeDefs'] = [];
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      headings.push({ level: headingMatch[1].length, text: headingMatch[2].substring(0, 100), line_number: i + 1 });
    }
    if (CODE_EXTENSIONS.has(ext)) {
      const fnMatch = trimmed.match(/(?:function\s+(\w+)|(?:async\s+)?\w+\s*[:=]\s*(?:async\s*)?\(|def\s+(\w+)|func\s+(?:\([^)]*\)\s+)?(\w+))/);
      if (fnMatch) {
        const name = fnMatch[1] || fnMatch[2] || fnMatch[3];
        if (name && !['if', 'while', 'for', 'switch', 'catch', 'with'].includes(name)) {
          codeDefs.push({ type: 'function', name, line_number: i + 1 });
        }
      }
      const classMatch = trimmed.match(/(?:class\s+(\w+)|interface\s+(\w+))/);
      if (classMatch) {
        const name = classMatch[1] || classMatch[2];
        if (name) codeDefs.push({ type: 'class', name, line_number: i + 1 });
      }
    }
  }

  const samples: DocMap['samples'] = [];
  for (let i = 0; i < lines.length; i += interval) {
    const trimmed = lines[i].trim();
    if (trimmed) samples.push({ line_number: i + 1, preview: trimmed.substring(0, 120) });
  }

  const keywordLocations: DocMap['keywordLocations'] = {};
  for (const kw of keywords) {
    const locations: { line_number: number; context: string }[] = [];
    const kwLower = kw.toLowerCase();
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].toLowerCase().includes(kwLower)) {
        locations.push({ line_number: i + 1, context: lines[i].trim().substring(0, 120) });
        if (locations.length >= 5) break;
      }
    }
    if (locations.length > 0) keywordLocations[kw] = locations;
  }

  return { stats, headings, codeDefs, samples, keywordLocations };
}

function formatDocMap(map: DocMap, filePath: string): string {
  const { stats, headings, codeDefs, samples, keywordLocations } = map;
  const lines: string[] = [];
  lines.push(`## File Map: ${filePath}`);
  lines.push('');
  lines.push('### Stats');
  lines.push(`- Lines: ${stats.total_lines.toLocaleString()}`);
  lines.push(`- Chars: ${stats.total_chars.toLocaleString()}`);
  lines.push(`- Est. tokens: ${stats.estimated_tokens.toLocaleString()}`);
  lines.push('');

  if (headings.length > 0) {
    lines.push('### Headings');
    const maxShow = 30;
    for (const h of headings.slice(0, maxShow)) {
      const indent = '  '.repeat(h.level - 1);
      lines.push(`${indent}L${h.line_number}: ${'#'.repeat(h.level)} ${h.text}`);
    }
    if (headings.length > maxShow) lines.push(`  ... +${headings.length - maxShow} more`);
    lines.push('');
  }

  if (codeDefs.length > 0) {
    lines.push('### Code Definitions');
    for (const d of codeDefs.slice(0, 30)) {
      lines.push(`  L${d.line_number}: [${d.type}] ${d.name}`);
    }
    if (codeDefs.length > 30) lines.push(`  ... +${codeDefs.length - 30} more`);
    lines.push('');
  }

  if (Object.keys(keywordLocations).length > 0) {
    lines.push('### Keyword Locations');
    for (const [kw, locs] of Object.entries(keywordLocations) as [string, any[]][]) {
      lines.push(`**"${kw}"** found at:`);
      for (const loc of locs) {
        lines.push(`  - L${loc.line_number}: \`${loc.context}\``);
      }
    }
    lines.push('');
  }

  if (samples.length > 0) {
    lines.push('### Line Samples');
    const shown = samples.slice(0, 40);
    for (const s of shown) {
      lines.push(`  L${s.line_number}: ${s.preview}`);
    }
    if (samples.length > 40) lines.push(`  ... (${samples.length} total)`);
    lines.push('');
  }

  lines.push('### How to Read');
  lines.push(`Use file_read with path "${filePath}" and optional lines/tail params to read sections.`);
  return lines.join('\n');
}

registerTool({
  definition: {
    name: 'file_map',
    description: `Get a structural overview before reading long content.
- For a FILE: returns stats (lines/chars/tokens), markdown headings, code definitions, sampled lines, and optional keyword locations — each with line numbers.
- For a DIRECTORY: returns a tree of entries; with keywords, locates them across readable files.
Use the reported line numbers with file_read's "lines" parameter to read specific sections.`,
    parameters: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Optional. File or directory path. Relative without a leading "/": resolved against the project directory first, then the workspace root (~/.Sally). A path starting with "/" is a real absolute filesystem path. Defaults to the project directory.',
        },
        keywords: {
          type: 'string',
          description: 'Optional. Comma-separated keywords to locate in the file(s).',
        },
        interval: {
          type: 'string',
          description: 'Optional. Line sampling interval (default: 100). Minimum: 10.',
        },
      },
      required: [],
    },
  },
  mode: 'server',
  execute: async (args, signal) => {
    void signal;
    const relPath = String(args.path ?? '') || '/';
    const keywords = args.keywords
      ? String(args.keywords).split(',').map((k) => k.trim()).filter(Boolean)
      : [];
    const interval = args.interval ? parseInt(String(args.interval), 10) : DEFAULT_SAMPLE_INTERVAL;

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
      return `Path not found: ${relPath}`;
    }

    if (stat.isDirectory()) {
      const entries = await readDirFlat(absolutePath);
      let output = `**File Map: ${relPath}**\n\n${formatDirTree(entries, relPath)}`;

      if (keywords.length > 0) {
        const files = entries.filter((e) => !e.isDirectory && isReadableFile(e.name));
        if (files.length > 0 && files.length <= 200) {
          const kwResults: string[] = [];
          for (const file of files) {
            try {
              const text = await readFileAsText(path.join(absolutePath, file.name), file.name, undefined, 'tsv');
              const lines = text.split('\n');
              for (const kw of keywords) {
                const kwLower = kw.toLowerCase();
                const matches: number[] = [];
                for (let i = 0; i < lines.length; i++) {
                  if (lines[i].toLowerCase().includes(kwLower)) {
                    matches.push(i + 1);
                    if (matches.length >= 3) break;
                  }
                }
                if (matches.length > 0) {
                  kwResults.push(`**${file.name}** - "${kw}" at L${matches.join(', L')}`);
                }
              }
            } catch { /* skip unreadable files */ }
          }
          output += kwResults.length > 0
            ? `\n\n### Keyword Matches\n${kwResults.join('\n')}`
            : `\n\n### Keyword Matches\nNo matches found for: ${keywords.join(', ')}`;
        }
      }
      return output;
    }

    // Single file
    if (isNaN(interval) || interval < 10) return 'interval must be >= 10';
    const fileName = relPath.split('/').pop() || relPath;
    const text = await readFileAsText(absolutePath, fileName, undefined, 'tsv');
    const docMap = generateDocMap(text, fileName, keywords, interval);
    return formatDocMap(docMap, relPath);
  },
});

