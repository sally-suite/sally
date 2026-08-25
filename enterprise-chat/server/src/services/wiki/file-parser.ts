/**
 * file-parser.ts — File Parser
 *
 * Converts PDF / Word / Markdown / code files into plain text for LLM processing.
 * Uses pdf-parse and mammoth for PDF and Word extraction.
 * Extraction results are cached to wiki/.cache/ directory.
 */

import path from 'path';
import fs from 'fs';
import { parseWordFile } from '../../utils/parse-word';

// ─── Supported code extensions ──────────────────────────────────────
const CODE_EXTS = new Set([
    '.py', '.js', '.ts', '.go', '.java', '.rs', '.cpp', '.c',
    '.sh', '.yaml', '.yml', '.toml', '.json', '.jsx', '.tsx',
    '.rb', '.php', '.swift', '.kt', '.scala', '.gradle',
]);

// ─── Text type extensions ──────────────────────────────────────────
const TEXT_EXTS = new Set(['.md', '.txt', '.rst', '.log', '.ini', '.cfg', '.conf', '.env']);

export interface ParseResult {
    /** Extracted plain text content */
    text: string;
    /** File type label */
    fileType: string;
    /** Whether the result was served from cache */
    fromCache: boolean;
}

/**
 * Extracts plain text from various file types, preferring cache when available.
 *
 * @param filePath - Absolute path to the file
 * @param cacheDir - Cache directory (.wiki/.cache/)
 * @returns Parse result
 */
export async function parseFile(filePath: string, cacheDir: string): Promise<ParseResult> {
    const fileName = path.basename(filePath);
    const ext = path.extname(fileName).toLowerCase();
    const cacheFile = path.join(cacheDir, fileName + '.txt');

    // Ensure cache directory exists
    fs.mkdirSync(cacheDir, { recursive: true });

    // Check cache: use cached result if the file hasn't changed
    const fileStat = fs.statSync(filePath);
    if (fs.existsSync(cacheFile)) {
        const cacheStat = fs.statSync(cacheFile);
        if (cacheStat.mtimeMs > fileStat.mtimeMs) {
            const cachedText = fs.readFileSync(cacheFile, 'utf-8');
            return { text: cachedText, fileType: guessFileType(ext), fromCache: true };
        }
    }

    let text = '';
    let fileType = guessFileType(ext);

    try {
        if (ext === '.pdf') {
            text = await extractPDF(filePath);
        } else if (ext === '.docx') {
            text = await extractDocx(filePath);
        } else if (ext === '.doc') {
            // .doc (legacy format) cannot be parsed directly; provide a notice
            text = `[Cannot parse legacy .doc format. Please convert to .docx and retry]\nFile: ${fileName}`;
        } else if (TEXT_EXTS.has(ext)) {
            text = extractText(filePath);
        } else if (CODE_EXTS.has(ext)) {
            text = extractCode(filePath);
        } else {
            // Attempt to read as plain text
            text = extractText(filePath);
        }
    } catch (error: any) {
        text = `[Parse failed] ${fileName}: ${error.message}`;
    }

    // Write to cache
    if (text) {
        fs.writeFileSync(cacheFile, text, 'utf-8');
    }

    return { text, fileType, fromCache: false };
}

/**
 * Determines the file type label
 */
function guessFileType(ext: string): string {
    if (ext === '.pdf') return 'PDF document';
    if (ext === '.docx' || ext === '.doc') return 'Word document';
    if (ext === '.md' || ext === '.rst') return 'Markdown document';
    if (ext === '.txt') return 'Text file';
    if (CODE_EXTS.has(ext)) return 'Code file';
    return 'Text file';
}

/**
 * Extracts text and tables from PDF
 */
async function extractPDF(filePath: string): Promise<string> {
    try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const pdfParse = require('pdf-parse');
        const dataBuffer = fs.readFileSync(filePath);
        const data = await pdfParse(dataBuffer);

        let text = `[PDF document: ${path.basename(filePath)}]\n`;
        text += `Pages: ${data.numpages}\n\n`;
        text += data.text || '';

        // Detect scanned documents: warn when content is too short
        if (!text || text.trim().length < 200) {
            text += '\n\n[⚠️ The PDF contains very little text and may be a scanned document. For better results, please convert to a searchable PDF.]';
        }

        return text;
    } catch (error: any) {
        if (error.code === 'MODULE_NOT_FOUND') {
            throw new Error('Missing dependency pdf-parse. Run: npm install pdf-parse');
        }
        throw error;
    }
}

/**
 * Extracts text from Word (.docx) files using the project's parse-word.ts utility.
 * Returns content converted to Markdown format for LLM processing.
 */
async function extractDocx(filePath: string): Promise<string> {
    try {
        const { markdown } = await parseWordFile(filePath, { imageMode: 'skip' });
        let text = `[Word document: ${path.basename(filePath)}]\n\n`;
        text += markdown || '';
        return text;
    } catch (error: any) {
        throw new Error(`Word parse failed: ${error.message}`);
    }
}

/**
 * Extracts plain text files
 */
function extractText(filePath: string): string {
    const raw = fs.readFileSync(filePath, 'utf-8');
    return `[Text file: ${path.basename(filePath)}]\n\n${raw}`;
}

/**
 * Extracts structural information from code files:
 * header comments + function/class signatures + docstrings
 */
function extractCode(filePath: string): string {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const lines = raw.split('\n');
    const ext = path.extname(filePath).toLowerCase();
    const result: string[] = [];
    result.push(`File path: ${path.basename(filePath)}`);

    // Header content (first 30 lines)
    const header = lines.slice(0, 30).join('\n');
    result.push(`[File header]\n${header}`);

    // Simple function/class extraction for TypeScript/JavaScript
    if (ext === '.ts' || ext === '.tsx' || ext === '.js' || ext === '.jsx') {
        result.push('\n[Structure extraction]');
        result.push(extractTSSignatures(lines));
    } else if (ext === '.py') {
        result.push('\n[Structure extraction]');
        result.push(extractPySignatures(lines));
    } else {
        // Other languages: return first 150 lines directly
        result.push('\n[Code content (first 150 lines)]');
        result.push(lines.slice(0, 150).join('\n'));
    }

    return result.join('\n\n');
}

/**
 * Extracts TypeScript/JavaScript function and class signatures
 */
function extractTSSignatures(lines: string[]): string {
    const sigs: string[] = [];
    let inComment = false;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();

        // Track multi-line comment state
        if (line.startsWith('/*')) inComment = true;
        if (line.endsWith('*/')) { inComment = false; continue; }
        if (inComment) continue;
        if (line.startsWith('//') || line.startsWith('*')) continue;

        // Match export function / function / async function
        const funcMatch = line.match(
            /(?:export\s+)?(?:async\s+)?function\s+(\w+)\s*\(([^)]*)\)/
        );
        if (funcMatch) {
            const name = funcMatch[1];
            const params = funcMatch[2];
            sigs.push(`function ${name}(${params})`);
            continue;
        }

        // Match arrow function assignment / const
        const arrowMatch = line.match(
            /(?:export\s+)?(?:const|let|var)\s+(\w+)\s*[:=]\s*(?:async\s*)?\(([^)]*)\)\s*(?::\s*\w+)?\s*=>/
        );
        if (arrowMatch) {
            const name = arrowMatch[1];
            const params = arrowMatch[2];
            sigs.push(`const ${name} = (${params}) => {...}`);
            continue;
        }

        // Match class
        const classMatch = line.match(/(?:export\s+)?(?:abstract\s+)?class\s+(\w+)/);
        if (classMatch) {
            sigs.push(`class ${classMatch[1]}`);
            continue;
        }

        // Match interface / type
        const intfMatch = line.match(/(?:export\s+)?interface\s+(\w+)/);
        if (intfMatch) {
            sigs.push(`interface ${intfMatch[1]}`);
            continue;
        }

        const typeMatch = line.match(/(?:export\s+)?type\s+(\w+)\s*=/);
        if (typeMatch) {
            sigs.push(`type ${typeMatch[1]} = ...`);
            continue;
        }
    }

    // Limit output to avoid excessive length
    if (sigs.length > 100) {
        return sigs.slice(0, 100).join('\n') + `\n... and ${sigs.length - 100} more signatures`;
    }

    return sigs.join('\n');
}

/**
 * Extracts Python function and class signatures (simplified regex-based)
 */
function extractPySignatures(lines: string[]): string {
    const sigs: string[] = [];

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        // Match def (function/method)
        const funcMatch = line.match(/^\s*def\s+(\w+)\s*\(([^)]*)\)/);
        if (funcMatch) {
            const name = funcMatch[1];
            const params = funcMatch[2];
            // Skip private methods
            if (name.startsWith('_') && name !== '__init__') continue;
            sigs.push(`def ${name}(${params})`);
            continue;
        }

        // Match class
        const classMatch = line.match(/^\s*class\s+(\w+)/);
        if (classMatch) {
            sigs.push(`class ${classMatch[1]}`);
            continue;
        }
    }

    if (sigs.length > 100) {
        return sigs.slice(0, 100).join('\n') + `\n... and ${sigs.length - 100} more signatures`;
    }

    return sigs.join('\n');
}