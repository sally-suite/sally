import { ITool, ChatState } from 'chat-list/types/plugin';
import { getProjectFileService } from 'chat-list/service/file';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

// webpack 5 worker setup (same as components/file-preview/renderers/pdf-renderer.tsx)
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/legacy/build/pdf.worker.mjs',
    import.meta.url,
).toString();

const DEFAULT_SCALE = 2;

interface RenderOptions {
    path: string;
    pages?: string;
    scale?: number;
}

/** Parse page expressions, e.g. "1-3,5" -> [1,2,3,5]; null means all pages. */
function parsePageRanges(expr?: string, numPages = 0): number[] | null {
    if (!expr || !String(expr).trim()) {
        return null;
    }
    const result: number[] = [];
    for (const part of String(expr).split(',')) {
        const seg = part.trim();
        if (!seg) continue;
        const m = seg.match(/^(\d+)\s*-\s*(\d+)$/);
        if (m) {
            const start = Math.max(1, parseInt(m[1], 10));
            const end = Math.min(numPages || Infinity, parseInt(m[2], 10));
            for (let i = start; i <= end; i++) {
                result.push(i);
            }
        } else if (/^\d+$/.test(seg)) {
            const n = parseInt(seg, 10);
            if (n >= 1 && n <= (numPages || n)) {
                result.push(n);
            }
        }
    }
    return [...new Set(result)].sort((a, b) => a - b);
}

/** Render a single PDF page to a PNG Blob. */
async function renderPageToPng(page: any, scale: number): Promise<Blob> {
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext('2d');
    // White background so transparent PNGs display correctly in some viewers
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    return new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((blob) => {
            if (blob) {
                resolve(blob);
            } else {
                reject(new Error('Failed to convert canvas to PNG'));
            }
        }, 'image/png');
    });
}

const func: ITool['func'] = async ({ path, pages, scale }: RenderOptions & { context?: ChatState }) => {
    try {
        const fileService = getProjectFileService();
        if (!fileService) {
            return 'No project selected. Please select a project first.';
        }

        const meta = await fileService.stat(path as string);
        if (!meta || meta.isDirectory) {
            return `File not found: ${path}. Make sure the file exists in the project files list.`;
        }

        const buffer = await fileService.readBinary(path as string);
        if (!buffer) {
            return `Failed to read file: ${path}`;
        }

        const loadingTask = pdfjsLib.getDocument({ data: buffer });
        const doc = await loadingTask.promise;
        try {
            const numPages = doc.numPages;
            const pageList = parsePageRanges(pages as string, numPages) ||
                Array.from({ length: numPages }, (_, i) => i + 1);
            if (!pageList.length) {
                return `No valid pages in range "${pages}". The PDF has ${numPages} page(s).`;
            }

            const renderScale = Number(scale) > 0 ? Number(scale) : DEFAULT_SCALE;

            // Output dir: same folder as PDF, folder name <name>_images
            const normalizedPath = (path as string).replace(/\\/g, '/');
            const dir = normalizedPath.includes('/')
                ? normalizedPath.slice(0, normalizedPath.lastIndexOf('/'))
                : '';
            const baseName = (meta.name || normalizedPath.split('/').pop() || 'document')
                .replace(/\.pdf$/i, '');
            const outputDir = `${dir ? dir + '/' : ''}${baseName}_images`;

            const savedPaths: string[] = [];
            for (const pageNum of pageList) {
                const page = await doc.getPage(pageNum);
                const blob = await renderPageToPng(page, renderScale);
                const outPath = `${outputDir}/page-${pageNum}.png`;
                await fileService.writeBinary(outPath, blob, { mimeType: 'image/png' });
                savedPaths.push(outPath);
                page.cleanup();
            }

            const lines = [
                `Converted ${savedPaths.length} page(s) of "${meta.name}" (${numPages} pages total) to PNG images:`,
                ...savedPaths.map((p) => `- ${p}`),
                '',
                'You can now use the analyze_image tool on these image paths to inspect their content.',
            ];
            return lines.join('\n');
        } finally {
            await loadingTask.destroy();
        }
    } catch (error: any) {
        return `Failed to convert PDF to images: ${error?.message || error}`;
    }
};

export default {
    name: 'pdf_to_image',
    description: 'Convert a PDF file to PNG images, one image per page. The images are saved to the project directory (e.g. /report_images/page-1.png) and the saved image paths are returned. Use this when you need to visually inspect a PDF (charts, layouts, scanned pages), e.g. followed by the analyze_image tool.',
    parameters: {
        type: 'object',
        properties: {
            path: {
                type: 'string',
                description: 'The file path of the PDF to convert (e.g. /report.pdf).'
            },
            pages: {
                type: 'string',
                description: 'Optional. Pages to convert, e.g. "1-3,5". Defaults to all pages.'
            },
            scale: {
                type: 'number',
                description: `Optional. Rendering scale for image resolution (default ${DEFAULT_SCALE}; higher means sharper but larger images).`
            }
        },
        required: ['path']
    },
    func
} as unknown as ITool;
