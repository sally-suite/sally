import { ChatState } from 'chat-list/types/plugin';
import { getProjectFileService } from 'chat-list/service/file';
import { formatFileSize, parseWord, parsePDF } from 'chat-list/utils/file';
import imageCache from 'chat-list/utils/image';
import XLSX from 'xlsx';
import { splitCommandArgs } from './parser';
import { requestUserApproval } from '../common/approval';

// ── helpers ──────────────────────────────────────────────────────────────────

const MAX_READ_CHARS = 20000;
const MAX_EXCEL_ROWS = 50;
const DEFAULT_SAMPLE_INTERVAL = 100;

const TEXT_EXTENSIONS = new Set([
    'txt', 'md', 'csv', 'json', 'xml', 'html', 'htm', 'yml', 'yaml',
    'js', 'ts', 'jsx', 'tsx', 'py', 'rb', 'go', 'rs', 'java', 'c', 'cpp',
    'h', 'hpp', 'css', 'scss', 'less', 'sql', 'sh', 'bash', 'zsh', 'toml',
    'ini', 'cfg', 'env', 'gitignore', 'log', 'svg',
]);

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico']);

interface FileArgs {
    path: string;
    content?: string;
    flags: Record<string, string | boolean>;
}

function stripQuotes(s: string): string {
    if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
        return s.slice(1, -1);
    }
    return s;
}

function parseFileArgs(args: string[], action = ''): FileArgs {
    const flags: Record<string, string | boolean> = {};
    const pathSegments: string[] = [];
    let content: string | undefined;

    // Resolve action from the first arg if it's a known action keyword
    const knownActions = ['map', 'grep', 'read', 'write', 'insert', 'replace', 'delete', 'mkdir'];
    let resolvedAction = action;
    if (!resolvedAction && args.length > 0 && knownActions.includes(args[0])) {
        resolvedAction = args[0];
        args = args.slice(1);
    }

    if (resolvedAction === 'map') {
        flags.map = true;
    } else if (resolvedAction === 'grep') {
        // First positional arg is the pattern
        if (args.length > 0 && !args[0].startsWith('-')) {
            flags.grep = args.shift()!;
        }
    }

    // Store the resolved action so it flows through to the handler
    flags._action = resolvedAction;

    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        if (arg === '--map') {
            flags.map = true;
        } else if (arg === '--grep') {
            flags.grep = args[++i] || '';
        } else if (arg === '--keywords') {
            flags.keywords = args[++i] || '';
        } else if (arg === '--interval') {
            flags.interval = args[++i] || '';
        } else if (arg === '--lines') {
            flags.lines = args[++i] || '';
        } else if (arg === '--tail') {
            flags.tail = args[++i] || '';
        } else if (arg === '--line') {
            flags.line = args[++i] || '';
        } else if (arg === '--before') {
            flags.before = args[++i] || '';
        } else if (arg === '--after') {
            flags.after = args[++i] || '';
        } else if (arg === '--old') {
            flags.old = args[++i] || '';
        } else if (arg === '--new') {
            flags.new = args[++i] || '';
        } else if (arg === '--content') {
            flags.content = args[++i] || '';
        } else if (!arg.startsWith('-')) {
            // For write/insert/replace/append, the content is the last positional arg
            // We only capture it as content if we already have a path (first positional is path)
            if (pathSegments.length > 0) {
                // Accumulate remaining positional args as content
                content = content ? content + '\n' + stripQuotes(arg) : stripQuotes(arg);
            } else {
                pathSegments.push(stripQuotes(arg));
            }
        }
    }

    // If --content flag was used, prefer its value
    if (flags.content) {
        content = flags.content as string;
    }

    return { path: pathSegments.join(' '), content, flags };
}

const CONVERTIBLE_EXTENSIONS = new Set(['docx', 'pdf', 'xlsx', 'xls']);

function isReadableFile(fileName: string): boolean {
    const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
    return TEXT_EXTENSIONS.has(ext) || CONVERTIBLE_EXTENSIONS.has(ext);
}

function isImageFile(fileName: string): boolean {
    const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
    return IMAGE_EXTENSIONS.has(ext);
}

function bufferToBase64(buffer: Uint8Array): string {
    let binary = '';
    const chunk = 8192;
    for (let i = 0; i < buffer.length; i += chunk) {
        binary += String.fromCharCode(...buffer.slice(i, i + chunk));
    }
    return btoa(binary);
}

function bufferToMarkdownTable(buffer: Uint8Array, maxRows = MAX_EXCEL_ROWS): string {
    const workbook = XLSX.read(buffer, { type: 'array' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    if (!sheet) return '(empty workbook)';
    const data: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    const preview = data.slice(0, maxRows + 1);
    if (!preview.length) return '(empty sheet)';
    const headers = preview[0] as any[];
    const rows = preview.slice(1);
    const headerRow = `| ${headers.join(' | ')} |`;
    const divider = `| ${headers.map(() => '---').join(' | ')} |`;
    const dataRows = rows.map(r => `| ${(r as any[]).join(' | ')} |`).join('\n');
    const sheetNames = workbook.SheetNames.join(', ');
    const totalRows = data.length - 1;
    const note = totalRows > maxRows
        ? `\n\n> Showing first ${maxRows} of ${totalRows} rows. Sheets: ${sheetNames}`
        : `\n\n> Sheets: ${sheetNames}`;
    return `${headerRow}\n${divider}\n${dataRows}${note}`;
}

async function readFileAsText(fs: any, filePath: string, fileName: string, mimeType?: string): Promise<string> {
    const buffer = await fs.readBinary(filePath);
    const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
    console.log('[file] readFileAsText', { filePath, fileName, ext, mimeType });
    if (ext === 'docx' || mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
        console.log('[file] parsing as docx');
        const file = new File(
            [buffer as unknown as ArrayBuffer],
            fileName,
            { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }
        );
        return await parseWord(file);
    }

    if (ext === 'pdf' || mimeType === 'application/pdf') {
        const file = new File([buffer as unknown as ArrayBuffer], fileName, { type: 'application/pdf' });
        return await parsePDF(file);
    }

    if (['xlsx', 'xls'].includes(ext)) {
        return bufferToMarkdownTable(buffer);
    }

    return new TextDecoder('utf-8').decode(buffer);
}

// ── output formatters ────────────────────────────────────────────────────────

function truncate(text: string, maxChars = MAX_READ_CHARS): string {
    if (text.length <= maxChars) return text;
    const head = text.slice(0, Math.floor(maxChars * 0.7));
    const tail = text.slice(-Math.floor(maxChars * 0.3));
    const omitted = text.length - maxChars;
    const totalLines = text.split('\n').length;
    return `${head}\n\n... [${omitted} chars / ~${totalLines} lines truncated] ...\n\n${tail}`;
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

// ── grep ─────────────────────────────────────────────────────────────────────

function buildGrepRegex(pattern: string): RegExp {
    const m = pattern.match(/^\/(.+)\/([gimsu]*)$/);
    if (m) {
        try { return new RegExp(m[1], m[2]); } catch { /* fall through */ }
    }
    const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(escaped, 'gi');
}

async function grepInFile(
    fs: any,
    filePath: string,
    pattern: string,
    contextLines: number
): Promise<string[]> {
    const results: string[] = [];
    const fileName = filePath.split('/').pop() || filePath;
    let text: string;
    try { text = await readFileAsText(fs, filePath, fileName); } catch { return results; }

    const lines = text.split('\n');
    const regex = buildGrepRegex(pattern);

    for (let i = 0; i < lines.length; i++) {
        if (regex.test(lines[i])) {
            const start = Math.max(0, i - contextLines);
            const end = Math.min(lines.length, i + contextLines + 1);
            if (results.length > 0) results.push('---');
            results.push(`**${filePath}** L${i + 1}:`);
            for (let j = start; j < end; j++) {
                const marker = j === i ? '>' : ' ';
                results.push(`  ${marker} ${j + 1}: ${lines[j]}`);
            }
        }
    }
    return results;
}

// ── directory tree ───────────────────────────────────────────────────────────

function formatDirTree(entries: { name: string; isDirectory: boolean; size?: number; path: string }[], basePath: string): string {
    if (entries.length === 0) return `(empty directory)`;

    const dirs = entries.filter(e => e.isDirectory);
    const files = entries.filter(e => !e.isDirectory);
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

// ── document map (inspired by md-map.ts) ─────────────────────────────────────

interface DocStats {
    total_lines: number;
    total_chars: number;
    estimated_tokens: number;
}

interface LineSample {
    line_number: number;
    preview: string;
}

interface Heading {
    level: number;
    text: string;
    line_number: number;
}

interface CodeBlock {
    start_line: number;
    end_line: number;
    language?: string;
}

interface CodeDef {
    type: 'function' | 'class' | 'import' | 'export';
    name: string;
    line_number: number;
}

interface DocStructure {
    headings: Heading[];
    code_blocks: CodeBlock[];
    code_defs: CodeDef[];
    tables: { start_line: number; preview: string }[];
    lists: { start_line: number; type: 'ordered' | 'unordered' }[];
}

interface KeywordLocation {
    line_number: number;
    context: string;
    suggested_range: [number, number];
}

interface DocMap {
    stats: DocStats;
    structure: DocStructure;
    samples: LineSample[];
    keyword_locations: Record<string, KeywordLocation[]>;
}

function analyzeStructure(lines: string[], fileName: string): DocStructure {
    const structure: DocStructure = {
        headings: [],
        code_blocks: [],
        code_defs: [],
        tables: [],
        lists: [],
    };

    const ext = fileName.split('.').pop()?.toLowerCase() ?? '';

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trim();

        // Markdown headings
        const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
        if (headingMatch) {
            structure.headings.push({
                level: headingMatch[1].length,
                text: headingMatch[2].substring(0, 100),
                line_number: i + 1,
            });
        }

        // Code blocks (``` fences)
        if (trimmed.startsWith('```')) {
            const langMatch = trimmed.match(/^```(\w*)/);
            let endLine = i + 1;
            for (let j = i + 1; j < lines.length; j++) {
                if (lines[j].trim().startsWith('```')) {
                    endLine = j + 1;
                    break;
                }
            }
            structure.code_blocks.push({
                start_line: i + 1,
                end_line: endLine,
                language: langMatch?.[1] || undefined,
            });
            i = endLine - 1;
            continue;
        }

        // Code definitions (function, class, import, export)
        if (['js', 'ts', 'jsx', 'tsx', 'py', 'go', 'rs', 'java', 'rb'].includes(ext)) {
            const fnMatch = trimmed.match(/(?:function\s+(\w+)|(?:async\s+)?(?:function\s+)?(\w+)\s*[:=]\s*(?:async\s*)?\(|def\s+(\w+)|func\s+(?:\([^)]*\)\s+)?(\w+))/);
            if (fnMatch) {
                const name = fnMatch[1] || fnMatch[2] || fnMatch[3] || fnMatch[4];
                if (name && !['if', 'while', 'for', 'switch', 'catch', 'with'].includes(name)) {
                    structure.code_defs.push({ type: 'function', name, line_number: i + 1 });
                }
            }

            const classMatch = trimmed.match(/(?:class\s+(\w+)|interface\s+(\w+))/);
            if (classMatch) {
                const name = classMatch[1] || classMatch[2];
                if (name) {
                    structure.code_defs.push({ type: 'class', name, line_number: i + 1 });
                }
            }

            const importMatch = trimmed.match(/^(?:import\s+(?:.*\s+from\s+)?['"]?(.+?)['"]?|from\s+['"](.+?)['"])/);
            if (importMatch) {
                const target = importMatch[1] || importMatch[2] || '';
                structure.code_defs.push({ type: 'import', name: target, line_number: i + 1 });
            }
        }

        // Lists
        if (trimmed.match(/^(\d+\.\s|[-*+]\s)/)) {
            structure.lists.push({
                start_line: i + 1,
                type: /^\d+\./.test(trimmed) ? 'ordered' : 'unordered',
            });
        }

        // Tables (lines with | that look like table rows)
        if (trimmed.includes('|') && trimmed.split('|').length >= 3 && !trimmed.startsWith('//')) {
            structure.tables.push({ start_line: i + 1, preview: trimmed.substring(0, 100) });
        }
    }

    return structure;
}

function findKeywordLocations(lines: string[], keywords: string[]): Record<string, KeywordLocation[]> {
    const result: Record<string, KeywordLocation[]> = {};
    for (const kw of keywords) {
        const locations: KeywordLocation[] = [];
        const kwLower = kw.toLowerCase();
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].toLowerCase().includes(kwLower)) {
                locations.push({
                    line_number: i + 1,
                    context: lines[i].trim().substring(0, 120),
                    suggested_range: [Math.max(1, i - 49), Math.min(lines.length, i + 50)],
                });
                if (locations.length >= 5) break;
            }
        }
        if (locations.length > 0) result[kw] = locations;
    }
    return result;
}

function generateDocMap(text: string, fileName: string, keywords: string[], interval: number): DocMap {
    const lines = text.split('\n');

    const stats: DocStats = {
        total_lines: lines.length,
        total_chars: text.length,
        estimated_tokens: Math.ceil(text.length / 4),
    };

    const structure = analyzeStructure(lines, fileName);

    const samples: LineSample[] = [];
    for (let i = 0; i < lines.length; i += interval) {
        const trimmed = lines[i].trim();
        if (trimmed) {
            samples.push({ line_number: i + 1, preview: trimmed.substring(0, 120) });
        }
    }

    const keyword_locations = keywords.length > 0 ? findKeywordLocations(lines, keywords) : {};

    return { stats, structure, samples, keyword_locations };
}

function formatDocMap(map: DocMap, filePath: string): string {
    const lines: string[] = [];
    const { stats, structure, samples, keyword_locations } = map;

    lines.push(`## File Map: ${filePath}`);
    lines.push('');

    // ── Stats ──
    lines.push('### Stats');
    lines.push(`- Lines: ${stats.total_lines.toLocaleString()}`);
    lines.push(`- Chars: ${stats.total_chars.toLocaleString()}`);
    lines.push(`- Est. tokens: ${stats.estimated_tokens.toLocaleString()}`);
    lines.push('');

    // ── Structure ──
    const hasStructure = structure.headings.length > 0
        || structure.code_blocks.length > 0
        || structure.code_defs.length > 0
        || structure.tables.length > 0
        || structure.lists.length > 0;

    if (hasStructure) {
        lines.push('### Structure');
    }

    if (structure.headings.length > 0) {
        const maxShow = 30;
        const shown = structure.headings.slice(0, maxShow);
        for (const h of shown) {
            const indent = '  '.repeat(h.level - 1);
            lines.push(`${indent}L${h.line_number}: ${'#'.repeat(h.level)} ${h.text}`);
        }
        if (structure.headings.length > maxShow) {
            lines.push(`  ... +${structure.headings.length - maxShow} more headings`);
        }
        lines.push('');
    }

    if (structure.code_defs.length > 0) {
        const maxShow = 30;
        const shown = structure.code_defs.slice(0, maxShow);
        for (const d of shown) {
            lines.push(`  L${d.line_number}: [${d.type}] ${d.name}`);
        }
        if (structure.code_defs.length > maxShow) {
            lines.push(`  ... +${structure.code_defs.length - maxShow} more definitions`);
        }
        lines.push('');
    }

    if (structure.code_blocks.length > 0) {
        const maxShow = 10;
        const shown = structure.code_blocks.slice(0, maxShow);
        for (const cb of shown) {
            const lang = cb.language ? ` (${cb.language})` : '';
            lines.push(`  L${cb.start_line}-${cb.end_line}: code block${lang}`);
        }
        if (structure.code_blocks.length > maxShow) {
            lines.push(`  ... +${structure.code_blocks.length - maxShow} more code blocks`);
        }
        lines.push('');
    }

    if (structure.tables.length > 0) {
        lines.push(`  Tables at: ${structure.tables.map(t => `L${t.start_line}`).join(', ')}`);
        lines.push('');
    }

    // ── Keyword locations ──
    if (Object.keys(keyword_locations).length > 0) {
        lines.push('### Keyword Locations');
        for (const [kw, locs] of Object.entries(keyword_locations)) {
            lines.push(`**"${kw}"** found at:`);
            for (const loc of locs) {
                lines.push(`  - L${loc.line_number}: \`${loc.context}\``);
                lines.push(`    suggest: \`--lines ${loc.suggested_range[0]}-${loc.suggested_range[1]}\``);
            }
        }
        lines.push('');
    }

    // ── Samples ──
    if (samples.length > 0) {
        lines.push('### Line Samples');
        lines.push('(non-empty lines sampled across the file)');
        lines.push('');
        // show at most 40 samples to keep output manageable
        const shown = samples.length <= 40 ? samples : samples.filter((_, i) => i % Math.ceil(samples.length / 40) === 0);
        for (const s of shown) {
            lines.push(`  L${s.line_number}: ${s.preview}`);
        }
        if (samples.length > 40) {
            lines.push(`  ... (${samples.length} samples total, showing ~40 key snapshots)`);
        }
        lines.push('');
    }

    // ── Usage hint ──
    lines.push('### How to Read');
    lines.push('Use these commands to read specific sections on demand:');
    lines.push(`  file read "${filePath}" --lines <N>           Read first N lines`);
    lines.push(`  file read "${filePath}" --lines <S>-<E>       Read lines S through E`);
    lines.push(`  file read "${filePath}" --tail <N>            Read last N lines`);
    lines.push(`  file grep <pattern> "${filePath}"             Search within this file`);

    return lines.join('\n');
}

// ── edit helpers ─────────────────────────────────────────────────────────────

/**
 * Find the line number (1-based) where `needle` appears as a substring.
 * Returns the first match. Throws if the needle is not unique or not found.
 */
function findLineByPattern(lines: string[], needle: string, label: string): number {
    // Try exact line match first
    for (let i = 0; i < lines.length; i++) {
        if (lines[i].trim() === needle.trim()) {
            return i + 1; // 1-based
        }
    }
    // Fall back to substring match
    const matches: number[] = [];
    for (let i = 0; i < lines.length; i++) {
        if (lines[i].includes(needle)) {
            matches.push(i + 1);
        }
    }
    if (matches.length === 0) throw new Error(`No line matching "${needle}" found for ${label}`);
    if (matches.length > 1) throw new Error(`Ambiguous: "${needle}" matches ${matches.length} lines (L${matches.join(', L')}) for ${label}. Use --line instead.`);
    return matches[0];
}

/**
 * Insert content into lines array at specified position (1-based).
 * Returns the resulting text.
 */
function insertAtLine(lines: string[], lineNum: number, content: string): string {
    // lineNum is 1-based. insert after lineNum-1 means splice at index lineNum
    // "before line N" => insert at index N-1
    // "after line N" => insert at index N
    lines.splice(lineNum, 0, content);
    return lines.join('\n');
}

/**
 * Replace the first exact occurrence of `oldText` in `source` with `newText`.
 * Throws if `oldText` is not found or is ambiguous.
 */
function replaceText(source: string, oldText: string, newText: string): string {
    if (!oldText) throw new Error('--old text is required for replace');
    const idx = source.indexOf(oldText);
    if (idx === -1) throw new Error(`Text to replace not found in file: "${oldText.substring(0, 80)}"`);
    // Check for uniqueness
    const secondIdx = source.indexOf(oldText, idx + 1);
    if (secondIdx !== -1) throw new Error(`Ambiguous: the old text appears more than once in the file. Use a more specific (larger) --old string.`);
    return source.slice(0, idx) + newText + source.slice(idx + oldText.length);
}

// ── display name ─────────────────────────────────────────────────────────────

export function formatFileDisplayName(command: string): string {
    const parts = splitCommandArgs(command);
    // parts[0] is "file", skip it
    const rest = parts.slice(1);
    if (rest.length === 0) return 'File';

    const action = rest[0]?.toLowerCase() || '';
    const { path, flags } = parseFileArgs(rest);
    const leaf = path.split('/').pop() || path;

    // file --map [path]
    if (flags.map) {
        const kwIdx = rest.indexOf('--keywords');
        const keywords = kwIdx !== -1 && rest[kwIdx + 1] ? rest[kwIdx + 1] : '';

        const intIdx = rest.indexOf('--interval');
        const interval = intIdx !== -1 && rest[intIdx + 1] ? rest[intIdx + 1] : '';

        const parts_display: string[] = [];
        if (leaf) {
            parts_display.push(`Map: ${leaf}`);
        } else {
            parts_display.push('Map Directory');
        }
        if (keywords) parts_display.push(`keywords: ${keywords}`);
        if (interval) parts_display.push(`interval: ${interval}`);

        return parts_display.join(', ');
    }

    // file --grep <pattern> [path]
    if (flags.grep) {
        const pattern = flags.grep as string;
        return leaf ? `Grep "${pattern}" in ${leaf}` : `Grep: "${pattern}"`;
    }

    // Write / Insert / Replace / Delete / Mkdir
    if (action === 'write') return leaf ? `Write: ${leaf}` : 'Write file';
    if (action === 'insert') {
        if (flags.line) return `Insert at L${flags.line} in ${leaf}`;
        if (flags.before) return `Insert before "${flags.before}" in ${leaf}`;
        if (flags.after) return `Insert after "${flags.after}" in ${leaf}`;
        return leaf ? `Append to: ${leaf}` : 'Append to file';
    }
    if (action === 'replace') return leaf ? `Replace in: ${leaf}` : 'Replace in file';
    if (action === 'delete') return leaf ? `Delete: ${leaf}` : 'Delete file';
    if (action === 'mkdir') return leaf ? `Mkdir: ${leaf}` : 'Create directory';

    // file <path> [flags] (read)
    const linesIdx = rest.indexOf('--lines');
    const tailIdx = rest.indexOf('--tail');

    if (linesIdx !== -1 && rest[linesIdx + 1]) {
        return `Read: ${leaf} L${rest[linesIdx + 1]}`;
    }
    if (tailIdx !== -1 && rest[tailIdx + 1]) {
        return `Read: ${leaf} (last ${rest[tailIdx + 1]} lines)`;
    }

    return `Read: ${leaf}`;
}

// ── main handler ─────────────────────────────────────────────────────────────

export const handleFileCommand = async (
    action: string,
    args: string[],
    _context: ChatState
): Promise<string> => {
    console.log('[file] handleFileCommand called', { action, args });

    const fs = getProjectFileService();
    if (!fs) {
        console.warn('[file] No project file service available');
        return 'No project selected. Please select a project first.';
    }

    const { path, content, flags } = parseFileArgs(args, action);
    const _action = (flags._action as string) || action;
    console.log('[file] parsed args', { path, content, flags, _action });

    // ── Write ──────────────────────────────────────────────────────────────
    if (_action === 'write') {
        if (!path) return 'Usage: file write <path> <content>';
        if (!content) return 'Usage: file write <path> <content> (content is required)';

        const approved = await requestUserApproval(
            `file write "${path}"`,
            'file_confirm.reason_file_write',
            _context
        );
        if (!approved) return 'File write cancelled by user.';

        console.log('[file] write', { path, contentLength: content.length });
        await fs.writeText(path, content);
        const lines = content.split('\n');
        return `Written to ${path}: ${lines.length} lines, ${content.length} chars`;
    }

    // ── Insert (append / --line / --before / --after) ──────────────────────
    if (_action === 'insert') {
        if (!path) return 'Usage: file insert <path> [--line N|--before <pattern>|--after <pattern>] <content>';
        if (!content) return 'Usage: file insert <path> [--line N|--before <pattern>|--after <pattern>] <content>';

        const approved = await requestUserApproval(
            `file insert into "${path}"`,
            'file_confirm.reason_file_edit',
            _context
        );
        if (!approved) return 'File insert cancelled by user.';

        // Check if file exists
        const exists = await fs.exists(path);
        let existingLines: string[] = [];
        if (exists) {
            const existingText = await fs.readText(path);
            existingLines = existingText.split('\n');
        }

        let newText: string;
        let insertDesc: string;

        if (flags.line) {
            // Insert before line N (1-based index for user, but splice works on 0-based)
            const lineNum = parseInt(flags.line as string, 10);
            if (isNaN(lineNum) || lineNum < 1) return '--line requires a positive integer';
            // "before line N" => splice at index N-1
            const insertIdx = Math.min(lineNum - 1, existingLines.length);
            existingLines.splice(insertIdx, 0, content);
            newText = existingLines.join('\n');
            insertDesc = `before line ${lineNum}`;
        } else if (flags.before) {
            const needle = flags.before as string;
            const targetLine = findLineByPattern(existingLines, needle, '--before');
            // "before line N" => insert at index N-1
            existingLines.splice(targetLine - 1, 0, content);
            newText = existingLines.join('\n');
            insertDesc = `before L${targetLine} (${needle})`;
        } else if (flags.after) {
            const needle = flags.after as string;
            const targetLine = findLineByPattern(existingLines, needle, '--after');
            // "after line N" => insert at index N
            existingLines.splice(targetLine, 0, content);
            newText = existingLines.join('\n');
            insertDesc = `after L${targetLine} (${needle})`;
        } else {
            // Default: append to end
            newText = existingLines.length > 0 ? existingLines.join('\n') + '\n' + content : content;
            insertDesc = 'at end';
        }

        await fs.writeText(path, newText);
        const newLines = newText.split('\n');
        return `Inserted ${insertDesc} in ${path}: now ${newLines.length} lines, ${newText.length} chars`;
    }

    // ── Replace ────────────────────────────────────────────────────────────
    if (_action === 'replace') {
        if (!path) return 'Usage: file replace <path> --old <text> --new <text>';
        const oldText = flags.old as string;
        const newText = flags.new as string;
        if (!oldText) return 'Usage: file replace <path> --old <text> --new <text>';

        const approved = await requestUserApproval(
            `file replace in "${path}"`,
            'file_confirm.reason_file_edit',
            _context
        );
        if (!approved) return 'File replace cancelled by user.';

        const existing = await fs.readText(path);
        const result = replaceText(existing, oldText, newText);
        await fs.writeText(path, result);
        return `Replaced in ${path}: ${result.length} chars`;
    }

    // ── Delete ─────────────────────────────────────────────────────────────
    if (_action === 'delete') {
        if (!path) return 'Usage: file delete <path>';
        const exists = await fs.exists(path);
        if (!exists) return `File not found: ${path}`;

        const approved = await requestUserApproval(
            `file delete "${path}"`,
            'file_confirm.reason_file_delete',
            _context
        );
        if (!approved) return 'File delete cancelled by user.';

        await fs.deleteFile(path);
        return `Deleted: ${path}`;
    }

    // ── Mkdir ──────────────────────────────────────────────────────────────
    if (_action === 'mkdir') {
        if (!path) return 'Usage: file mkdir <path>';
        await fs.mkdir(path);
        return `Created directory: ${path}`;
    }

    // ── --map ──────────────────────────────────────────────────────────────
    if (flags.map) {
        console.log('[file] --map branch', { path });
        const dirPath = path || '';
        const meta = await fs.stat(dirPath);
        if (!meta) {
            console.warn('[file] --map path not found', { dirPath });
            return `Path not found: ${dirPath}`;
        }
        console.log('[file] --map meta', { name: meta.name, isDirectory: meta.isDirectory, mimeType: meta.mimeType });

        const keywords = flags.keywords
            ? (flags.keywords as string).split(',').map(k => k.trim()).filter(Boolean)
            : [];

        // Directory: show file tree + optional keyword search
        if (meta.isDirectory) {
            const entries = await fs.readDir(dirPath);
            console.log('[file] --map directory entries', { count: entries.length });
            let output = `**File Map: ${dirPath}**\n\n${formatDirTree(entries, dirPath)}`;

            if (keywords.length > 0) {
                const files = entries.filter(e => !e.isDirectory && isReadableFile(e.name));
                if (files.length > 0 && files.length <= 200) {
                    const kwResults: string[] = [];
                    for (const file of files) {
                        try {
                            const text = await readFileAsText(fs, file.path, file.name);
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
                                    kwResults.push(`**${file.name}** — "${kw}" at L${matches.join(', L')}`);
                                }
                            }
                        } catch { /* skip unreadable files */ }
                    }
                    if (kwResults.length > 0) {
                        output += `\n\n### Keyword Matches\n${kwResults.join('\n')}`;
                    } else {
                        output += `\n\n### Keyword Matches\nNo matches found for: ${keywords.join(', ')}`;
                    }
                }
            }

            return output;
        }

        // Single file: generate document map

        const interval = flags.interval ? parseInt(flags.interval as string, 10) : DEFAULT_SAMPLE_INTERVAL;
        if (isNaN(interval) || interval < 10) {
            console.warn('[file] --map invalid interval', { interval });
            return '--interval must be >= 10';
        }

        console.log('[file] --map reading file', { dirPath, keywords, interval });
        const text = await readFileAsText(fs, dirPath, meta.name, meta.mimeType);
        console.log('[file] --map file read, length:', text?.length);
        const docMap = generateDocMap(text, meta.name, keywords, interval);
        console.log('[file] --map docMap generated', {
            stats: docMap.stats,
            headings: docMap.structure.headings.length,
            codeDefs: docMap.structure.code_defs.length,
            samples: docMap.samples.length,
            keywords: Object.keys(docMap.keyword_locations).length,
        });
        return formatDocMap(docMap, dirPath);
    }

    // ── --grep ─────────────────────────────────────────────────────────────
    if (flags.grep) {
        console.log('[file] --grep branch', { pattern: flags.grep, path });
        const pattern = flags.grep as string;
        if (!pattern) {
            console.warn('[file] --grep missing pattern');
            return 'Usage: file --grep <pattern> [path] [--lines <n>]';
        }

        const contextLines = parseInt(flags.lines as string, 10) || 0;
        const searchPath = path || '';
        console.log('[file] --grep params', { pattern, searchPath, contextLines });

        const meta = await fs.stat(searchPath);
        if (!meta) {
            console.warn('[file] --grep path not found', { searchPath });
            return `Path not found: ${searchPath}`;
        }

        let allResults: string[] = [];

        if (meta.isDirectory) {
            console.log('[file] --grep directory scan', { searchPath });
            const entries = await fs.readDir(searchPath, { recursive: true });
            console.log(entries)
            console.log('[file] --grep directory entries', { count: entries.length });
            const files = entries.filter(e => !e.isDirectory);
            console.log('[file] --grep directory scan', { totalEntries: entries.length, files: files.length });

            if (files.length === 0) return `No files found in: ${searchPath}`;

            const textFiles = files.filter(e => isReadableFile(e.name));
            console.log('[file] --grep text files', { count: textFiles.length });
            if (textFiles.length === 0) return `No text files found in: ${searchPath}`;
            if (textFiles.length > 200) return `Too many files (${textFiles.length}). Narrow the search path.`;

            for (const file of textFiles) {
                const results = await grepInFile(fs, file.path, pattern, contextLines);
                allResults.push(...results);
            }
        } else {
            console.log('[file] --grep single file search', { searchPath });
            allResults = await grepInFile(fs, searchPath, pattern, contextLines);
        }

        console.log('[file] --grep results', { matchCount: allResults.length });
        if (allResults.length === 0) return `No matches for "${pattern}" in ${searchPath}`;

        const output = allResults.join('\n');
        return `**grep "${pattern}" in ${searchPath}**\n\n${truncate(output)}`;
    }

    // ── Read file ──────────────────────────────────────────────────────────
    if (!path) {
        console.log('[file] no path provided, showing usage');
        return `Usage:
  file read <path>                      Read file content
  file read <path> --lines <N>          Read first N lines
  file read <path> --lines <S>-<E>      Read lines S through E
  file read <path> --tail <N>           Read last N lines
  file map [path]                       Show directory tree or file document map
  file map [path] --keywords <k1,k2>    Map with keyword locations
  file map [path] --interval <n>        Map with custom sample interval
  file grep <pattern> [path]            Search text (--lines <N> for context)
  file write <path> <content>           Create or overwrite a file
  file insert <path> [--line N|--before <p>|--after <p>] <content>  Insert or append content
  file replace <path> --old <text> --new <text>  Replace text in file
  file delete <path>                    Delete a file
  file mkdir <path>                     Create a directory`;
    }

    console.log('[file] read file branch', { path, flags });
    const meta = await fs.stat(path);
    if (!meta) {
        console.warn('[file] file not found', { path });
        return `File not found: ${path}`;
    }
    console.log('[file] read meta', { name: meta.name, size: meta.size, mimeType: meta.mimeType, isDirectory: meta.isDirectory });

    if (meta.isDirectory) {
        console.log('[file] path is a directory, redirecting');
        return `"${path}" is a directory. Use **file map "${path}"** to list contents.`;
    }

    if (isImageFile(meta.name)) {
        console.log('[file] image file detected', { path });
        return `**${meta.name}** (${formatFileSize(meta.size)})\n\nYou can show ![${meta.name}](${path}) to user, or insert it into current document by markdown, or use analyze_image tool to analyze the image.`;
    }

    const text = await readFileAsText(fs, path, meta.name, meta.mimeType);
    console.log(text)
    console.log('[file] read result', { hasContent: !!(text || text === ''), length: text?.length });
    if (!text && text !== '') {
        console.warn('[file] failed to read file', { path });
        return `Failed to read file: ${path}`;
    }

    if (flags.tail) {
        const n = parseInt(flags.tail as string, 10);
        if (isNaN(n) || n <= 0) {
            console.warn('[file] invalid --tail value', { tail: flags.tail });
            return '--tail requires a positive number';
        }
        console.log('[file] returning tail', { lines: n });
        return `**${meta.name}** (${formatFileSize(meta.size)})\n\n${sliceTail(text, n)}`;
    }

    if (flags.lines) {
        console.log('[file] returning lines range', { lines: flags.lines });
        return `**${meta.name}** (${formatFileSize(meta.size)})\n\n${sliceLines(text, flags.lines as string)}`;
    }

    console.log('[file] returning full content (truncated)');
    return `**${meta.name}** (${formatFileSize(meta.size)})\n\n${truncate(text)}`;
};
