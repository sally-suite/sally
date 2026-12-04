import { ITool } from 'chat-list/types/plugin';
import { getProjectFileService } from 'chat-list/service/file';
import { formatFileSize, parseWord, parsePDF } from 'chat-list/utils/file';
import XLSX from 'xlsx';

// ── helpers ──────────────────────────────────────────────────────────────────

const MAX_ROWS = 50;
const MAX_TEXT_CHARS = 20000;

function truncate(text: string): string {
    if (text.length <= MAX_TEXT_CHARS) return text;
    const head = text.slice(0, Math.floor(MAX_TEXT_CHARS * 0.7));
    const tail = text.slice(-Math.floor(MAX_TEXT_CHARS * 0.3));
    return `${head}\n\n...[${text.length - MAX_TEXT_CHARS} chars truncated]...\n\n${tail}`;
}

function bufferToMarkdownTable(buffer: Uint8Array, sheetName?: string, maxRows = MAX_ROWS): string {
    const workbook = XLSX.read(buffer, { type: 'array' });
    const targetSheet = sheetName
        ? workbook.Sheets[sheetName]
        : workbook.Sheets[workbook.SheetNames[0]];

    if (!targetSheet) return '(sheet not found)';

    const data: any[][] = XLSX.utils.sheet_to_json(targetSheet, { header: 1, defval: '' });
    const preview = data.slice(0, maxRows + 1); // +1 for header row

    // Build markdown table
    if (!preview || preview.length === 0) return '(empty sheet)';
    const headers = preview[0] as any[];
    const rows = preview.slice(1);

    const headerRow = `| ${headers.join(' | ')} |`;
    const divider = `| ${headers.map(() => '---').join(' | ')} |`;
    const dataRows = rows.map(r => `| ${(r as any[]).join(' | ')} |`).join('\n');

    const sheetNames = workbook.SheetNames.join(', ');
    const totalRows = data.length - 1;
    const truncatedNote = totalRows > maxRows
        ? `\n\n> ⚠️ Showing first ${maxRows} of ${totalRows} rows. Sheets: ${sheetNames}`
        : `\n\n> Sheets: ${sheetNames}`;

    return `${headerRow}\n${divider}\n${dataRows}${truncatedNote}`;
}

// ── Tool definition ───────────────────────────────────────────────────────────

const readFileContent: ITool = {
    name: 'read_file_content',
    description: `Read the content of a project file by its path.
- Text files (txt, md, csv, json): returns raw text (truncated if very large).
- Excel files (xlsx, xls): returns a Markdown table preview (first ${MAX_ROWS} rows per sheet).
- Word documents (.docx): returns extracted Markdown text.
- PDF files (.pdf): returns extracted plain text.
- Images: returns a data-URI for vision-capable models.
Use file paths from the project files list (relative to project root, e.g. /report.xlsx).`,
    parameters: {
        type: 'object',
        properties: {
            path: {
                type: 'string',
                description: 'The file path from the project files list (e.g. /report.xlsx).'
            },
            sheet_name: {
                type: 'string',
                description: '(Optional) For Excel files: the sheet name to read. Defaults to the first sheet.'
            },
            max_rows: {
                type: 'number',
                description: `(Optional) For tabular files: max rows to return (default ${MAX_ROWS}).`
            }
        },
        required: ['path']
    },
    func: async ({ path: filePath, sheet_name, max_rows = MAX_ROWS }) => {
        const fs = getProjectFileService();
        if (!fs) {
            return `No project selected. Please select a project first.`;
        }

        const meta = await fs.stat(filePath as string);
        if (!meta || meta.isDirectory) {
            return `File not found: ${filePath}. Make sure the file exists in the project files list.`;
        }

        const buffer = await fs.readBinary(filePath as string);
        if (!buffer) {
            return `Failed to read file: ${filePath}`;
        }

        const fileName = meta.name;
        const fileType = meta.mimeType ?? '';
        const ext = fileName.split('.').pop()?.toLowerCase() ?? '';

        // ── Excel / CSV ──────────────────────────────────────────────────────
        if (['xlsx', 'xls', 'csv'].includes(ext)) {
            const table = bufferToMarkdownTable(buffer, sheet_name as string | undefined, max_rows as number);
            return `**${fileName}** (${formatFileSize(meta.size)})\n\n${table}`;
        }

        // ── Word (.docx) ─────────────────────────────────────────────────────
        if (ext === 'docx' || fileType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
            const file = new File(
                [buffer as unknown as ArrayBuffer],
                fileName,
                { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }
            );
            const markdown = await parseWord(file);
            return `**${fileName}** (${formatFileSize(meta.size)})\n\n${truncate(markdown)}`;
        }

        // ── PDF ──────────────────────────────────────────────────────────────
        if (ext === 'pdf' || fileType === 'application/pdf') {
            const file = new File([buffer as unknown as ArrayBuffer], fileName, { type: 'application/pdf' });
            const text = await parsePDF(file);
            return `**${fileName}** (${formatFileSize(meta.size)})\n\n${truncate(text)}`;
        }

        // ── Images ───────────────────────────────────────────────────────────
        if (fileType.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) {
            // const mimeType = fileType || `image/${ext}`;
            // const base64 = btoa(String.fromCharCode(...buffer));
            // return `data:${mimeType};base64,${base64}`;
            return "Image read not support";
        }

        // ── Plain text / JSON / Markdown ─────────────────────────────────────
        const text = new TextDecoder('utf-8').decode(buffer);
        return `**${fileName}** (${formatFileSize(meta.size)})\n\n${truncate(text)}`;
    }
};

export default readFileContent;
