/**
 * file-parser.ts — File Parser
 *
 * Converts PDF / Word / Excel / Markdown / code files into plain text or
 * markdown for LLM processing. Parsing is aligned with the agent-loop
 * file_read tool (services/agent-loop/tools/fs.ts): docx via the OOXML→
 * Markdown converter (mammoth fallback, images extracted content-hash
 * deduped), pdf via pdf-parse, xlsx via a markdown table.
 * Extraction results are cached to wiki/.cache/ directory.
 */

import path from 'path';
import fs from 'fs';
import fsp from 'fs/promises';
import mammoth from 'mammoth';
import { convertBufferToMarkdown } from '../../utils/word-to-markdown';
import { createImageStore } from '../../utils/image-store';
import { bufferToMarkdownTable } from '../agent-loop/tools/fs';
// pdf-parse ships no type declarations; typed locally to avoid the debug-mode
// default-export quirk when required outside a module context.
const pdfParse: (buffer: Buffer) => Promise<{ text: string; numpages?: number }> = require('pdf-parse');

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
            text = await extractDocx(filePath, cacheDir);
        } else if (ext === '.xlsx' || ext === '.xls') {
            text = extractExcel(filePath);
        } else if (ext === '.doc') {
            // .doc (legacy format) cannot be parsed directly; provide a notice
            text = `[Cannot parse legacy .doc format. Please convert to .docx and retry]\nFile: ${fileName}`;
        } else if (TEXT_EXTS.has(ext)) {
            text = await extractText(filePath);
        } else if (CODE_EXTS.has(ext)) {
            text = await extractCode(filePath);
        } else {
            // Attempt to read as plain text
            text = await extractText(filePath);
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
    if (ext === '.xlsx' || ext === '.xls') return 'Excel document';
    if (ext === '.md' || ext === '.rst') return 'Markdown document';
    if (ext === '.txt') return 'Text file';
    if (CODE_EXTS.has(ext)) return 'Code file';
    return 'Text file';
}

/**
 * Extracts text and tables from PDF (aligned with agent-loop/tools/fs.ts)
 */
async function extractPDF(filePath: string): Promise<string> {
    const buffer = await fsp.readFile(filePath);
    const data = await pdfParse(buffer);

    let text = `[PDF document: ${path.basename(filePath)}]\n`;
    text += `Pages: ${data.numpages ?? 'unknown'}\n\n`;
    text += data.text || '';

    // Detect scanned documents: warn when content is too short
    if (!text || text.trim().length < 200) {
        text += '\n\n[⚠️ The PDF contains very little text and may be a scanned document. For better results, please convert to a searchable PDF.]';
    }

    return text;
}

/**
 * Extracts text from Word (.docx) files via the OOXML→Markdown converter
 * (aligned with agent-loop/tools/fs.ts readFileAsText). Supports OMML formulas
 * as $...$/$$...$$ LaTeX, headings, lists, tables, bold/italic and bookmarks.
 * Images are extracted (content-hash deduped) into a folder named after the
 * docx under <cacheDir>/images/, referenced by paths relative to cacheDir.
 * Falls back to mammoth plain text if conversion fails.
 */
async function extractDocx(filePath: string, cacheDir: string): Promise<string> {
    const buffer = await fsp.readFile(filePath);
    try {
        const docDir = path.dirname(filePath);
        const baseName = path.basename(filePath).replace(/\.[^.]+$/, '');
        const imagesDir = path.join(cacheDir, 'images', baseName);
        const imageStore = createImageStore(imagesDir, path.relative(cacheDir, imagesDir));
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
            let text = `[Word document: ${path.basename(filePath)}]\n\n${markdown}`;
            if (savedPaths.size > 0) {
                const plural = savedPaths.size > 1 ? 's' : '';
                text += `\n\n> Images extracted to: ${path.relative(cacheDir, imagesDir)} (${savedPaths.size} file${plural}, deduplicated by content hash)`;
            }
            return text;
        }
    } catch (error: any) {
        console.warn('[file-parser] docx->markdown conversion failed, falling back to mammoth:', error?.message ?? error);
    }
    const result = await mammoth.extractRawText({ buffer });
    return `[Word document: ${path.basename(filePath)}]\n\n${result.value}`;
}

/**
 * Extracts an Excel workbook's first sheet as a markdown table
 * (reuses agent-loop/tools/fs.ts bufferToMarkdownTable, first 50 rows).
 */
function extractExcel(filePath: string): string {
    const buffer = fs.readFileSync(filePath);
    return `[Excel document: ${path.basename(filePath)}]\n\n${bufferToMarkdownTable(buffer)}`;
}

/**
 * Extracts plain text files
 */
async function extractText(filePath: string): Promise<string> {
    const raw = await fsp.readFile(filePath, 'utf-8');
    return `[Text file: ${path.basename(filePath)}]\n\n${raw}`;
}

/**
 * Extracts structural information from code files:
 * header comments + function/class signatures + docstrings
 */
async function extractCode(filePath: string): Promise<string> {
    const raw = await fsp.readFile(filePath, 'utf-8');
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