import { ITool } from 'chat-list/types/plugin';
import { getProjectFileService } from 'chat-list/service/file';
import { formatFileSize, parseWord, parsePDF } from 'chat-list/utils/file';
import XLSX from 'xlsx';

const MAX_READ_CHARS = 20000;

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico']);

function isImageFile(fileName: string): boolean {
    const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
    return IMAGE_EXTENSIONS.has(ext);
}

function truncate(text: string, maxChars = MAX_READ_CHARS): string {
    if (text.length <= maxChars) return text;
    const head = text.slice(0, Math.floor(maxChars * 0.7));
    const tail = text.slice(-Math.floor(maxChars * 0.3));
    const omitted = text.length - maxChars;
    return `${head}\n\n... [${omitted} chars truncated] ...\n\n${tail}`;
}

function bufferToMarkdownTable(buffer: Uint8Array, maxRows = 50): string {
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
    if (ext === 'docx' || mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
        const file = new File([buffer as unknown as ArrayBuffer], fileName, { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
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

const fileRead: ITool = {
    name: 'file_read',
    displayName: 'File Read',
    description: `Read the content of a file by its path. Supports text files, Excel (returns markdown table), Word docs, and PDFs.
PDF text carries \`## [Page N]\` markers — cite a page as \`[p.N](path#p=N)\`.
Use optional parameters to read specific sections: --lines N (first N lines), --lines S-E (range), --tail N (last N lines).`,
    parameters: {
        type: 'object',
        properties: {
            path: {
                type: 'string',
                description: 'The file path (relative to project root, e.g. /src/hello.py).'
            },
            lines: {
                type: 'string',
                description: 'Optional. Read first N lines (e.g. "50") or a range (e.g. "10-30").'
            },
            tail: {
                type: 'string',
                description: 'Optional. Read last N lines (e.g. "20"). Takes precedence over lines.'
            }
        },
        required: ['path']
    },
    formatDisplayName: (args: any) => {
        const path = args.path as string | undefined;
        if (path) {
            const leaf = path.split('/').pop() || path;
            if (args.tail) {
                return `Read: ${leaf} (last ${args.tail} lines)`;
            }
            if (args.lines) {
                return `Read: ${leaf} L${args.lines}`;
            }
            return `Read: ${leaf}`;
        }
        return 'Read file';
    },
    func: async (args) => {
        const path = args.path as string;
        const linesFlag = args.lines as string | undefined;
        const tailFlag = args.tail as string | undefined;

        const fs = getProjectFileService();
        if (!fs) return 'No project selected. Please select a project first.';
        if (!path) return 'Error: path is required';

        const meta = await fs.stat(path);
        if (!meta) return `File not found: ${path}`;
        if (meta.isDirectory) return `"${path}" is a directory. Use file_map to list contents.`;

        if (isImageFile(meta.name)) {
            return `**${meta.name}** (${formatFileSize(meta.size)})\n\nYou can show ![${meta.name}](${path}) to user, or insert it into document by markdown, or use analyze_image tool to analyze the image.`;
        }

        const text = await readFileAsText(fs, path, meta.name, meta.mimeType);
        if (!text && text !== '') return `Failed to read file: ${path}`;

        if (tailFlag) {
            const n = parseInt(tailFlag, 10);
            if (isNaN(n) || n <= 0) return 'tail requires a positive number';
            return `**${meta.name}** (${formatFileSize(meta.size)})\n\n${sliceTail(text, n)}`;
        }
        if (linesFlag) {
            return `**${meta.name}** (${formatFileSize(meta.size)})\n\n${sliceLines(text, linesFlag)}`;
        }
        return `**${meta.name}** (${formatFileSize(meta.size)})\n\n${truncate(text)}`;
    }
};

export default fileRead;