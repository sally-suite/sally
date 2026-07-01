import { ITool } from 'chat-list/types/plugin';
import { getProjectFileService } from 'chat-list/service/file';
import { formatFileSize, parseWord, parsePDF } from 'chat-list/utils/file';
import XLSX from 'xlsx';

const DEFAULT_SAMPLE_INTERVAL = 100;

function formatDirTree(entries: { name: string; isDirectory: boolean; size?: number; path: string }[], basePath: string): string {
    if (entries.length === 0) return '(empty directory)';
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

async function readFileAsText(fs: any, filePath: string, fileName: string, mimeType?: string): Promise<string> {
    const buffer = await fs.readBinary(filePath);
    const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
    if (ext === 'docx' || mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
        const file = new File([buffer as unknown as ArrayBuffer], fileName, { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
        return await parseWord(file);
    }
    if (ext === 'pdf' || mimeType === 'application/pdf') {
        const file = new File([buffer as unknown as ArrayBuffer], fileName, { type: 'application/pdf' });
        return await parsePDF(file);
    }
    if (['xlsx', 'xls'].includes(ext)) {
        const workbook = XLSX.read(buffer, { type: 'array' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        if (!sheet) return '';
        const data: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
        return data.map((r: any[]) => (r as any[]).join('\t')).join('\n');
    }
    return new TextDecoder('utf-8').decode(buffer);
}

function generateDocMap(text: string, fileName: string, keywords: string[], interval: number) {
    const lines = text.split('\n');
    const stats = {
        total_lines: lines.length,
        total_chars: text.length,
        estimated_tokens: Math.ceil(text.length / 4),
    };

    // Analyze structure
    const headings: { level: number; text: string; line_number: number }[] = [];
    const codeDefs: { type: string; name: string; line_number: number }[] = [];
    const ext = fileName.split('.').pop()?.toLowerCase() ?? '';

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trim();
        const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
        if (headingMatch) {
            headings.push({ level: headingMatch[1].length, text: headingMatch[2].substring(0, 100), line_number: i + 1 });
        }
        if (['js', 'ts', 'jsx', 'tsx', 'py', 'go', 'rs', 'java', 'rb'].includes(ext)) {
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

    // Line samples
    const samples: { line_number: number; preview: string }[] = [];
    for (let i = 0; i < lines.length; i += interval) {
        const trimmed = lines[i].trim();
        if (trimmed) samples.push({ line_number: i + 1, preview: trimmed.substring(0, 120) });
    }

    // Keyword locations
    const keywordLocations: Record<string, { line_number: number; context: string }[]> = {};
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

function formatDocMap(map: any, filePath: string): string {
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

const TEXT_EXTENSIONS = new Set([
    'txt', 'md', 'csv', 'json', 'xml', 'html', 'htm', 'yml', 'yaml',
    'js', 'ts', 'jsx', 'tsx', 'py', 'rb', 'go', 'rs', 'java', 'c', 'cpp',
    'h', 'hpp', 'css', 'scss', 'less', 'sql', 'sh', 'bash', 'zsh', 'toml',
    'ini', 'cfg', 'env', 'gitignore', 'log', 'svg',
]);

function isReadableFile(fileName: string): boolean {
    const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
    return TEXT_EXTENSIONS.has(ext) || ['docx', 'pdf', 'xlsx', 'xls'].includes(ext);
}

const fileMap: ITool = {
    name: 'file_map',
    displayName: 'File Map',
    description: `Generate a structural map of a file or directory.
- For a directory: shows the file tree.
- For a file: shows stats, headings, code definitions, line samples, and optional keyword locations.
Use this to understand a file's structure before reading specific sections.`,
    parameters: {
        type: 'object',
        properties: {
            path: {
                type: 'string',
                description: 'File or directory path (relative to project root). Defaults to project root if empty.'
            },
            keywords: {
                type: 'string',
                description: 'Optional. Comma-separated keywords to locate in the file(s).'
            },
            interval: {
                type: 'string',
                description: 'Optional. Line sampling interval (default: 100). Minimum: 10.'
            }
        },
        required: []
    },
    formatDisplayName: (args: any) => {
        const path = args.path as string | undefined;
        const keywords = args.keywords as string | undefined;
        if (path) {
            const leaf = path.split('/').pop() || path;
            const parts: string[] = [`Map: ${leaf}`];
            if (keywords) parts.push(`keywords: ${keywords}`);
            return parts.join(', ');
        }
        return 'Map Directory';
    },
    func: async (args) => {
        const dirPath = (args.path as string) || '';
        const keywords = args.keywords
            ? (args.keywords as string).split(',').map((k: string) => k.trim()).filter(Boolean)
            : [];
        const interval = args.interval ? parseInt(args.interval as string, 10) : DEFAULT_SAMPLE_INTERVAL;

        const fs = getProjectFileService();
        if (!fs) return 'No project selected. Please select a project first.';

        const meta = await fs.stat(dirPath);
        if (!meta) return `Path not found: ${dirPath}`;

        if (meta.isDirectory) {
            const entries = await fs.readDir(dirPath);
            let output = `**File Map: ${dirPath}**\n\n${formatDirTree(entries, dirPath)}`;

            if (keywords.length > 0) {
                const files = entries.filter((e: any) => !e.isDirectory && isReadableFile(e.name));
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
                                    kwResults.push(`**${file.name}** - "${kw}" at L${matches.join(', L')}`);
                                }
                            }
                        } catch { /* skip */ }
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

        // Single file
        if (isNaN(interval) || interval < 10) return 'interval must be >= 10';
        const text = await readFileAsText(fs, dirPath, meta.name, meta.mimeType);
        const docMap = generateDocMap(text, meta.name, keywords, interval);
        return formatDocMap(docMap, dirPath);
    }
};

export default fileMap;