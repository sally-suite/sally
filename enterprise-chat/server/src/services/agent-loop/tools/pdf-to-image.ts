/**
 * pdf_to_image: server-side port of the frontend pdf-to-image tool.
 * Renders each requested PDF page to a PNG using pdfjs-dist (legacy ESM build)
 * with @napi-rs/canvas as the server-side canvas implementation, and saves the
 * images next to the source PDF in a "<name>_images" directory.
 * Ported from packages/chat-list/tools/common/pdf-to-image.
 * @module services/agent-loop/tools/pdf-to-image
 */

import fs from 'fs/promises';
import path from 'path';
import { registerTool } from '../registry';
import { validatePathSafe } from './fs';

// pdfjs-dist is pure ESM while this project compiles to CommonJS, so it must be
// imported dynamically through a Function wrapper (same trick as routes/pandoc.ts).
const _esmImport = new Function('specifier', 'return import(specifier)') as (
  s: string,
) => Promise<any>;

// @napi-rs/canvas ships prebuilt binaries; its 2D context is compatible with
// pdfjs-dist's render pipeline on Node. pdfjs expects the browser globals
// (Path2D, ImageData, DOMMatrix) to exist, so polyfill them from the canvas pkg.
// NOTE: the binary lives in a platform-specific optional dependency
// (e.g. @napi-rs/canvas-darwin-arm64). Load lazily and tolerate absence so a
// missing native package degrades to a per-call error instead of crashing the
// whole agent tool chain at startup.
let canvasPkg: (typeof import('@napi-rs/canvas')) | null = null;
try {
  canvasPkg = require('@napi-rs/canvas') as typeof import('@napi-rs/canvas');
} catch (err) {
  console.warn(
    '[pdf-to-image] @napi-rs/canvas is not available; pdf_to_image tool will be disabled.',
    err instanceof Error ? err.message : err,
  );
}
if (canvasPkg) {
  for (const key of ['Path2D', 'ImageData', 'DOMMatrix'] as const) {
    if (!(globalThis as any)[key] && (canvasPkg as any)[key]) {
      (globalThis as any)[key] = (canvasPkg as any)[key];
    }
  }
}

const DEFAULT_SCALE = 2;

/** Resolve the standard_fonts directory shipped with pdfjs-dist. */
function getStandardFontDataUrl(): string | undefined {
  try {
    return `file://${path.join(
      path.dirname(require.resolve('pdfjs-dist/package.json')),
      'standard_fonts',
    )}${path.sep}`;
  } catch {
    return undefined;
  }
}

/** 解析页码表达式，如 "1-3,5" -> [1,2,3,5]；不传则返回 null 表示全部页 */
function parsePageRanges(expr?: string, numPages = 0): number[] | null {
  if (!expr || !String(expr).trim()) return null;
  const result: number[] = [];
  for (const part of String(expr).split(',')) {
    const seg = part.trim();
    if (!seg) continue;
    const m = seg.match(/^(\d+)\s*-\s*(\d+)$/);
    if (m) {
      const start = Math.max(1, parseInt(m[1], 10));
      const end = Math.min(numPages || Infinity, parseInt(m[2], 10));
      for (let i = start; i <= end; i++) result.push(i);
    } else if (/^\d+$/.test(seg)) {
      const n = parseInt(seg, 10);
      if (n >= 1 && n <= (numPages || n)) result.push(n);
    }
  }
  return [...new Set(result)].sort((a, b) => a - b);
}

/** 将单个 PDF 页面渲染为 PNG Buffer（白色背景，避免透明 PNG 显示异常） */
async function renderPageToPng(page: any, scale: number): Promise<Buffer> {
  if (!canvasPkg) {
    throw new Error(
      '@napi-rs/canvas native module is not available in this installation',
    );
  }
  const { createCanvas } = canvasPkg;
  const viewport = page.getViewport({ scale });
  const canvas = createCanvas(Math.floor(viewport.width), Math.floor(viewport.height));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  return canvas.encode('png');
}
registerTool({
  definition: {
    name: 'pdf_to_image',
    description:
      'Convert a PDF file to PNG images, one image per page. The images are saved next to the PDF in a "<name>_images" directory (e.g. /report_images/page-1.png) and the saved image paths are returned. Use this when you need to visually inspect a PDF (charts, layouts, scanned pages); the user can view the images by referencing them as markdown, e.g. ![page-1](/report_images/page-1.png).',
    parameters: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'The file path of the PDF to convert (e.g. /report.pdf).',
        },
        pages: {
          type: 'string',
          description: 'Optional. Pages to convert, e.g. "1-3,5". Defaults to all pages.',
        },
        scale: {
          type: 'number',
          description: `Optional. Rendering scale for image resolution (default ${DEFAULT_SCALE}; higher means sharper but larger images).`,
        },
      },
      required: ['path'],
    },
  },
  mode: 'server',
  execute: async (args, signal) => {
    void signal;
    const relPath = String(args.path ?? '');
    if (!relPath.trim()) return 'Error: path is required';

    let absolutePath: string;
    try {
      // Write semantics: rendered PNGs are written next to the source PDF.
      absolutePath = validatePathSafe(relPath, { write: true });
    } catch {
      return `Error: invalid path "${relPath}"`;
    }

    let stat;
    try {
      stat = await fs.stat(absolutePath);
    } catch {
      return `File not found: ${relPath}. Make sure the file exists in the project files list.`;
    }
    if (stat.isDirectory()) return `"${relPath}" is a directory.`;

    const buffer: Buffer = await fs.readFile(absolutePath);

    const pdfjsLib = await _esmImport('pdfjs-dist/legacy/build/pdf.mjs');
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
      standardFontDataUrl: getStandardFontDataUrl(),
    });
    const doc = await loadingTask.promise;
    try {
      const numPages = doc.numPages;
      const pageList =
        parsePageRanges(args.pages as string, numPages) ||
        Array.from({ length: numPages }, (_, i) => i + 1);
      if (!pageList.length) {
        return `No valid pages in range "${args.pages}". The PDF has ${numPages} page(s).`;
      }

      const renderScale = Number(args.scale) > 0 ? Number(args.scale) : DEFAULT_SCALE;

      // 输出目录：与 PDF 同目录，命名为 <name>_images
      const normalized = relPath.replace(/\\/g, '/');
      const dir = path.dirname(absolutePath);
      const baseName = (path.basename(normalized) || 'document').replace(/\.pdf$/i, '');
      const outputDir = path.join(dir, `${baseName}_images`);
      await fs.mkdir(outputDir, { recursive: true });

      const relDir = normalized.includes('/')
        ? normalized.slice(0, normalized.lastIndexOf('/')) + '/'
        : '';
      const savedPaths: string[] = [];
      for (const pageNum of pageList) {
        const page = await doc.getPage(pageNum);
        const png = await renderPageToPng(page, renderScale);
        const fileName = `page-${pageNum}.png`;
        await fs.writeFile(path.join(outputDir, fileName), png);
        savedPaths.push(`${relDir}${baseName}_images/${fileName}`);
        page.cleanup();
      }

      const lines = [
        `Converted ${savedPaths.length} page(s) of "${path.basename(normalized)}" (${numPages} pages total) to PNG images:`,
        ...savedPaths.map((p) => `- ${p}`),
        '',
        'You can show these images to the user by referencing them as markdown, e.g. ![page-1](<image path>).',
      ];
      return lines.join('\n');
    } finally {
      await loadingTask.destroy();
    }
  },
});