import { ITool } from 'chat-list/types/plugin';
import { getProjectFileService } from 'chat-list/service/file';
import { parseWord, parsePDF } from 'chat-list/utils/file';
import XLSX from 'xlsx';

function buildGrepRegex(pattern: string): RegExp {
    const m = pattern.match(/^\/(.+)\/([gimsu]*)$/);
    if (m) {
        try { return new RegExp(m[1], m[2]); } catch { /* fall through */ }
    }
    const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(escaped, 'gi');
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
        return data.map((r: any[]) => r.join('\t')).join('\n');
    }
    return new TextDecoder('utf-8').decode(buffer);
}

async function grepInFile(fs: any, filePath: string, pattern: string, contextLines: number): Promise<string[]> {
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

function truncate(text: string, maxChars = 20000): string {
    if (text.length <= maxChars) return text;
    const head = text.slice(0, Math.floor(maxChars * 0.7));
    const tail = text.slice(-Math.floor(maxChars * 0.3));
    return `${head}\n\n... [${text.length - maxChars} chars truncated] ...\n\n${tail}`;
}

const fileGrep: ITool = {
    name: 'file_grep',
    displayName: 'File Grep',
    description: `Search for a pattern in files. Supports plain text search or regex (e.g. /pattern/flags).
If path is a directory, searches all readable files recursively.
Use lines param for context lines around matches.`,
    parameters: {
        type: 'object',
        properties: {
            pattern: {
                type: 'string',
                description: 'Text or regex pattern to search for. Use /pattern/flags for regex.'
            },
            path: {
                type: 'string',
                description: 'File or directory path to search in (relative to project root). Defaults to project root if empty.'
            },
            lines: {
                type: 'string',
                description: 'Optional. Number of context lines around each match (default: 0).'
            }
        },
        required: ['pattern']
    },
    formatDisplayName: (args: any) => {
        const pattern = args.pattern as string | undefined;
        const path = args.path as string | undefined;
        if (pattern) {
            if (path) {
                const leaf = path.split('/').pop() || path;
                return `Grep "${pattern}" in ${leaf}`;
            }
            return `Grep: "${pattern}"`;
        }
        return 'Search files';
    },
    func: async (args) => {
        const pattern = args.pattern as string;
        const searchPath = (args.path as string) || '';
        const contextLines = parseInt(args.lines as string, 10) || 0;

        const fs = getProjectFileService();
        if (!fs) return 'No project selected. Please select a project first.';
        if (!pattern) return 'Error: pattern is required';

        const meta = await fs.stat(searchPath);
        if (!meta && searchPath) return `Path not found: ${searchPath}`;

        let allResults: string[] = [];

        if (!meta || meta.isDirectory) {
            const entries = await fs.readDir(searchPath, { recursive: true });
            const files = entries.filter((e: any) => !e.isDirectory && isReadableFile(e.name));
            if (files.length === 0) return `No readable files found in: ${searchPath || '.'}`;
            if (files.length > 200) return `Too many files (${files.length}). Narrow the search path.`;
            for (const file of files) {
                const results = await grepInFile(fs, file.path, pattern, contextLines);
                allResults.push(...results);
            }
        } else {
            allResults = await grepInFile(fs, searchPath, pattern, contextLines);
        }

        if (allResults.length === 0) return `No matches for "${pattern}" in ${searchPath || '.'}`;
        const output = allResults.join('\n');
        return `**grep "${pattern}" in ${searchPath || '.'}**\n\n${truncate(output)}`;
    }
};

export default fileGrep;