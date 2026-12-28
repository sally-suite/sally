/**
 * PDF annotation tools (server-side agent-loop registration).
 *
 * Each PDF maps to a sidecar JSON: `comments/<filePath>.json`
 * (`docs/paper.pdf` → `comments/docs/paper.pdf.json`).
 *
 * Coordinates: on write, pdfjs parses the page text server-side, locates the
 * quote, and converts it to page-relative ratio coordinates (same source as
 * the frontend rendering viewport, so zoom-independent). file_read extracts
 * PDF text via pdfjs too, so quotes the model copies match the text matched
 * here. When locating fails, rects is left empty and the frontend falls back
 * to a text search.
 *
 * Tools:
 * - pdf_list_comments: list existing annotations of a PDF
 * - pdf_add_comment: add one annotation with author='agent'
 * - pdf_remove_comment: remove an annotation
 * @module services/agent-loop/tools/pdf-comments
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { registerTool } from '../registry';
import { validatePathSafe } from './fs';

// pdfjs-dist is ESM-only while this project compiles to CommonJS, so it can
// only be imported dynamically through a Function wrapper.
const _esmImport = new Function('specifier', 'return import(specifier)') as (
  s: string,
) => Promise<any>;

/** Page-relative ratio coordinates (0-1 of page width/height), matching the frontend PdfCommentRect. */
interface PdfRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Max pages for the whole-document fallback scan when the quote is not on the given page (keeps huge PDFs from stalling the tool). */
const MAX_SCAN_PAGES = 200;

/** Standard fonts dir bundled with pdfjs-dist; missing it only causes extraction warnings, text results are unaffected. */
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

function normalizeWhitespace(text: string | undefined | null): string {
  return (text || '').replace(/\s+/g, ' ').trim();
}

/** Per-page text index: joined text + the text item behind each character + viewport (for coordinate conversion). */
interface PageTextIndex {
  /** Normalized joined text (whitespace runs collapsed to single spaces). */
  text: string;
  /** Index into items for each character of text. */
  charItem: number[];
  items: any[];
  transform: number[];
  width: number;
  height: number;
}

/**
 * Read the text index of one page.
 *
 * The PDF textLayer renders per text item, and items are not guaranteed to
 * carry space characters between them, so whitespace is normalized per
 * character (same rule as the frontend findQuoteRects) while recording a
 * char → item map used to back-resolve matched text into rectangles.
 */
async function loadPageTextIndex(
  doc: any,
  pdfjsLib: any,
  pageNumber: number,
): Promise<PageTextIndex | null> {
  try {
    const page = await doc.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const items = (content.items as any[]).filter(
      (item) => typeof item?.str === 'string' && item.str.length > 0,
    );
    let text = '';
    const charItem: number[] = [];
    let prevSpace = false;
    items.forEach((item, index) => {
      const raw = `${item.str || ''}${item.hasEOL ? ' ' : ''}`;
      for (const ch of raw) {
        const isSpace = /\s/.test(ch);
        if (isSpace) {
          if (prevSpace) continue;
          text += ' ';
          charItem.push(index);
          prevSpace = true;
        } else {
          text += ch;
          charItem.push(index);
          prevSpace = false;
        }
      }
    });
    page.cleanup?.();
    if (!text.trim()) return null;
    return {
      text,
      charItem,
      items,
      transform: viewport.transform,
      width: viewport.width,
      height: viewport.height,
    };
  } catch {
    return null;
  }
}

/** Locate the quote in page text (prefix/suffix disambiguate repeated text). */
function findQuoteRange(
  text: string,
  quote: string,
  prefix?: string,
  suffix?: string,
): { start: number; end: number } | null {
  const normalizedQuote = normalizeWhitespace(quote);
  if (!normalizedQuote) return null;
  const normalizedPrefix = normalizeWhitespace(prefix);
  const normalizedSuffix = normalizeWhitespace(suffix);

  let start = -1;
  if (normalizedPrefix) {
    const prefixIdx = text.indexOf(normalizedPrefix);
    if (prefixIdx >= 0) {
      start = text.indexOf(normalizedQuote, prefixIdx + normalizedPrefix.length);
    }
  }
  if (start < 0 && normalizedSuffix) {
    const suffixIdx = text.lastIndexOf(normalizedSuffix);
    if (suffixIdx >= 0) {
      const candidate = text.lastIndexOf(normalizedQuote, suffixIdx);
      if (candidate >= 0) start = candidate;
    }
  }
  if (start < 0) start = text.indexOf(normalizedQuote);
  if (start < 0) return null;
  return { start, end: Math.min(text.length, start + normalizedQuote.length) };
}

/** Convert the matched char range into ratio-coordinate rects (adjacent items on the same line merge into one highlight). */
function rectsForRange(
  pdfjsLib: any,
  index: PageTextIndex,
  range: { start: number; end: number },
): PdfRect[] {
  const covered = new Set<number>();
  for (let i = range.start; i < range.end; i += 1) {
    const itemIndex = index.charItem[i];
    if (typeof itemIndex === 'number') covered.add(itemIndex);
  }
  if (covered.size === 0) return [];

  const rects: PdfRect[] = [];
  for (const itemIndex of [...covered].sort((a, b) => a - b)) {
    const item = index.items[itemIndex];
    if (!item?.transform) continue;
    const tx = pdfjsLib.Util.transform(index.transform, item.transform);
    const fontHeight = Math.hypot(tx[2], tx[3]) || Math.abs(Number(item.height) || 0) || 10;
    const width = Math.abs(Number(item.width) || 0);
    if (!(width > 0) || !(fontHeight > 0)) continue;
    // tx[5] is the baseline: the glyph box sits ~0.82 font-heights above it and ~0.18 below.
    const left = tx[4];
    const top = tx[5] - fontHeight * 0.82;
    const rect: PdfRect = {
      x: left / index.width,
      y: top / index.height,
      w: width / index.width,
      h: fontHeight / index.height,
    };
    // Clamp to page bounds
    rect.x = Math.max(0, Math.min(1, rect.x));
    rect.y = Math.max(0, Math.min(1, rect.y));
    rect.w = Math.max(0, Math.min(1 - rect.x, rect.w));
    rect.h = Math.max(0, Math.min(1 - rect.y, rect.h));
    if (rect.w <= 0.001 || rect.h <= 0.001) continue;

    const last = rects[rects.length - 1];
    const sameLine = last && Math.abs(last.y - rect.y) < 0.012;
    const adjacent = last && Math.abs(rect.x - (last.x + last.w)) < 0.012;
    if (sameLine && adjacent) {
      last.w = Math.max(last.w, rect.x + rect.w - last.x);
    } else {
      rects.push(rect);
    }
  }
  return rects;
}

/**
 * Locate the quote and produce ratio coordinates.
 *
 * Checks the given page first; when not found, scans other pages (the model
 * occasionally passes a wrong page number) and returns the real page on hit.
 * Returns null when the quote is nowhere in the PDF (usually the model
 * paraphrased or rewrote the original text).
 */
async function locateQuote(
  absPdfPath: string,
  pageNumber: number,
  quote: string,
  prefix?: string,
  suffix?: string,
): Promise<{ page: number; rects: PdfRect[]; corrected: boolean } | null> {
  let pdfjsLib: any;
  try {
    pdfjsLib = await _esmImport('pdfjs-dist/legacy/build/pdf.mjs');
  } catch {
    return null;
  }

  let doc: any;
  try {
    const data = new Uint8Array(await fs.readFile(absPdfPath));
    const standardFontDataUrl = getStandardFontDataUrl();
    doc = await pdfjsLib.getDocument({
      data,
      useSystemFonts: false,
      ...(standardFontDataUrl ? { standardFontDataUrl } : {}),
    }).promise;
  } catch {
    return null;
  }

  try {
    const target = await loadPageTextIndex(doc, pdfjsLib, pageNumber);
    if (target) {
      const range = findQuoteRange(target.text, quote, prefix, suffix);
      if (range) {
        const rects = rectsForRange(pdfjsLib, target, range);
        if (rects.length > 0) return { page: pageNumber, rects, corrected: false };
      }
    }

    const total = Math.min(doc.numPages, MAX_SCAN_PAGES);
    for (let page = 1; page <= total; page += 1) {
      if (page === pageNumber) continue;
      const index = await loadPageTextIndex(doc, pdfjsLib, page);
      if (!index) continue;
      const range = findQuoteRange(index.text, quote, prefix, suffix);
      if (!range) continue;
      const rects = rectsForRange(pdfjsLib, index, range);
      if (rects.length > 0) return { page, rects, corrected: true };
    }
    return null;
  } catch {
    return null;
  } finally {
    await doc.destroy?.();
  }
}

/** Sidecar path: docs/paper.pdf → comments/docs/paper.pdf.json */
function pdfCommentsSidecarPath(filePath: string): string {
    const clean = String(filePath || '').split('?')[0].split('#')[0].replace(/^\/+/, '');
    return clean ? `comments/${clean}.json` : '';
}

/** Resolve the sidecar absolute path (write ops pass write:true to ensure it resolves within the project root) */
function resolveSidecarAbsPath(filePath: string, write = false): string {
    const rel = pdfCommentsSidecarPath(filePath);
    if (!rel) throw new Error('invalid file path');
    return validatePathSafe(rel, write ? { write: true } : undefined);
}

/** Read the sidecar; returns an empty array when missing or corrupt. */
async function readSidecar(filePath: string): Promise<any[]> {
    let abs: string;
    try {
        abs = resolveSidecarAbsPath(filePath);
    } catch {
        return [];
    }
    try {
        const text = await fs.readFile(abs, 'utf-8');
        if (!text.trim()) return [];
        const parsed = JSON.parse(text);
        const raw: any[] = Array.isArray(parsed)
            ? parsed
            : Array.isArray(parsed?.comments) ? parsed.comments : [];
        return raw;
    } catch {
        return [];
    }
}

/** Write the sidecar (creates parent directories automatically). */
async function writeSidecar(filePath: string, comments: any[]): Promise<void> {
    const abs = resolveSidecarAbsPath(filePath, true);
    const dir = path.dirname(abs);
    await fs.mkdir(dir, { recursive: true });
    const payload = {
        version: 1,
        file: String(filePath || '').split('?')[0].split('#')[0].replace(/^\/+/, ''),
        updatedAt: new Date().toISOString(),
        comments,
    };
    await fs.writeFile(abs, JSON.stringify(payload, null, 2), 'utf-8');
}

/** Serialize writes per file (prevents concurrent overwrites). */
const writeChains = new Map<string, Promise<unknown>>();
function enqueueWrite<T>(filePath: string, task: () => Promise<T>): Promise<T> {
    const key = pdfCommentsSidecarPath(filePath);
    const previous = writeChains.get(key) ?? Promise.resolve();
    const next = previous.then(task, task);
    writeChains.set(key, next.catch(() => undefined));
    return next;
}

// ─── Tool 1: pdf_list_comments ──────────────────────────────────────────────
registerTool({
    definition: {
        name: 'pdf_list_comments',
        description: `List all existing annotations (both user-added and agent-added) for a PDF file. Each annotation contains page number, quoted text, author ("me" or "agent"), and comment body. Use this before adding new comments to avoid duplicates, or to summarize the user's existing annotations.`,
        parameters: {
            type: 'object',
            properties: {
                path: {
                    type: 'string',
                    description: 'The PDF file path (e.g. "docs/paper.pdf"). Relative without a leading "/" resolves against the project directory.',
                },
                author: {
                    type: 'string',
                    description: 'Optional. Filter by author: "me" for user annotations, "agent" for AI annotations. Omit to get all.',
                    enum: ['me', 'agent'],
                },
            },
            required: ['path'],
        },
    },
    mode: 'server',
    execute: async (args, signal) => {
        void signal;
        const filePath = String(args.path ?? '');
        const authorFilter = args.author as 'me' | 'agent' | undefined;
        if (!filePath.trim()) return 'Error: path is required';
        if (!/\.pdf$/i.test(filePath)) return `Error: "${filePath}" is not a PDF file`;

        try {
            validatePathSafe(filePath);
        } catch {
            return `Error: invalid path "${filePath}"`;
        }

        const all = await readSidecar(filePath);
        const filtered = authorFilter ? all.filter((c: any) => c?.author === authorFilter) : all;
        if (filtered.length === 0) {
            return JSON.stringify({ file: filePath, count: 0, comments: [] });
        }

        // Slim output: only the fields the agent actually needs (no rects - the agent has no use for coordinates)
        const slim = filtered.map((c: any) => ({
            id: c.id,
            page: c.page,
            quote: c.quote,
            body: c.body,
            author: c.author,
            createdAt: c.createdAt,
            resolved: c.resolved,
        }));
        return JSON.stringify({ file: filePath, count: slim.length, comments: slim }, null, 2);
    },
});

// ─── Tool 2: pdf_add_comment ────────────────────────────────────────────────
registerTool({
    definition: {
        name: 'pdf_add_comment',
        description: `Add an AI-generated annotation to a PDF file. The annotation is rendered as a blue highlight in the user's preview. You MUST provide the page number and copy the quote VERBATIM from the output of file_read (do not paraphrase, translate, or fix typos - the server locates the text on the page to place the highlight). Optional prefix/suffix around the quote helps disambiguate when the same text appears multiple times.

The tool result reports "located": true/false. If it is false, the quote was not found in the PDF text, so the annotation is saved without a highlight (the preview falls back to a text search). The annotation is still kept - do NOT delete and re-add it. If the highlight matters, add a NEW annotation with a different (shorter) exact substring copied verbatim from the file_read output; retrying the exact same page + quote + body is skipped as a duplicate.

Example usage:
{ "path": "docs/paper.pdf", "page": 3, "quote": "This method achieves state-of-the-art results", "prefix": "On page 3, the authors claim ", "body": "State-of-the-art results should be verified against the latest benchmarks." }`,
        parameters: {
            type: 'object',
            properties: {
                path: {
                    type: 'string',
                    description: 'The PDF file path (e.g. "docs/paper.pdf").',
                },
                page: {
                    type: 'number',
                    description: 'Page number (1-indexed). Use the [Page N] markers in file_read output to find the correct page.',
                    minimum: 1,
                },
                quote: {
                    type: 'string',
                    description: 'The exact text to annotate (copy verbatim from the PDF text). The preview will search for this text on the specified page to position the highlight.',
                },
                body: {
                    type: 'string',
                    description: 'Your annotation text (what you want to say about this passage).',
                },
                prefix: {
                    type: 'string',
                    description: 'Optional. A few words BEFORE the quote to help disambiguate when the same quote appears multiple times on the page. E.g. "In section 2, we show that "',
                },
                suffix: {
                    type: 'string',
                    description: 'Optional. A few words AFTER the quote to help disambiguate. E.g. " which is important for the evaluation."',
                },
            },
            required: ['path', 'page', 'quote', 'body'],
        },
    },
    mode: 'server',
    execute: async (args, signal) => {
        void signal;
        const filePath = String(args.path ?? '');
        const page = Number(args.page);
        const quote = String(args.quote ?? '');
        const body = String(args.body ?? '');
        const prefix = args.prefix ? String(args.prefix) : undefined;
        const suffix = args.suffix ? String(args.suffix) : undefined;

        if (!filePath.trim()) return 'Error: path is required';
        if (!/\.pdf$/i.test(filePath)) return `Error: "${filePath}" is not a PDF file`;
        if (!Number.isInteger(page) || page < 1) return 'Error: page must be a positive integer';
        if (!quote.trim()) return 'Error: quote is required';
        if (!body.trim()) return 'Error: body (your annotation text) is required';

        // Quote length guard: too short mismatches easily, too long is usually an LLM hallucination
        if (quote.length < 4) return 'Error: quote is too short (min 4 chars) to reliably locate the text';
        if (quote.length > 1000) return 'Error: quote is too long (max 1000 chars); quote should be a concise passage, not the whole page';

        try {
            validatePathSafe(filePath);
        } catch {
            return `Error: invalid path "${filePath}"`;
        }

        // Check the PDF exists (early error so the agent learns the path is wrong)
        let absPdfPath: string;
        try {
            absPdfPath = validatePathSafe(filePath);
            await fs.access(absPdfPath);
        } catch {
            return `Error: PDF file not found at "${filePath}". Make sure the file exists in the project.`;
        }

        // Locate the text server-side via pdfjs and compute ratio coordinates: the annotation is saved with coordinates, so the preview highlights it right away.
        const located = await locateQuote(absPdfPath, page, quote, prefix, suffix);
        const effectivePage = located?.page ?? page;

        // Build the annotation (rects left empty when locating fails; the frontend falls back to a quote search at render time)
        const comment = {
            id: randomUUID(),
            page: effectivePage,
            rects: located?.rects ?? [],
            quote: quote.trim(),
            prefix: prefix?.trim(),
            suffix: suffix?.trim(),
            body: body.trim(),
            author: 'agent' as const,
            createdAt: new Date().toISOString(),
        };

        try {
            const updated = await enqueueWrite(filePath, async () => {
                const current = await readSidecar(filePath);
                // Dedupe: skip when an agent annotation with the same page + quote + body already exists
                const duplicate = current.some((c: any) =>
                    c?.author === 'agent'
                    && c.page === effectivePage
                    && c.quote === comment.quote
                    && c.body === comment.body
                );
                if (duplicate) return current;
                const next = [...current, comment];
                await writeSidecar(filePath, next);
                return next;
            });

            const inserted = updated.some((c: any) => c.id === comment.id);
            // On duplicate, surface the existing annotation so the agent does
            // not delete + re-add in a loop to "fix" it.
            const existing = !inserted
                ? updated.find((c: any) =>
                    c?.author === 'agent'
                    && c.page === effectivePage
                    && c.quote === comment.quote
                    && c.body === comment.body
                )
                : undefined;
            const actionMsg = !inserted
                ? `Skipped duplicate annotation (same page, quote, and body already exists${existing?.rects?.length ? ', already highlighted' : ', without highlight'}). Do NOT delete and re-add the same annotation; it already has id ${existing?.id}. Only add a new annotation with a different quote or body.`
                : located
                    ? `Added annotation to "${filePath}" page ${effectivePage}${located.corrected ? ` (the quote is actually on page ${effectivePage}, not page ${page})` : ''}.`
                    : `Saved annotation to "${filePath}" page ${effectivePage}, but the quote was NOT found in the PDF text, so no highlight will be shown (the annotation itself is kept). If the highlight matters, add a NEW annotation (not the same quote + body, which is skipped as duplicate) with a shorter exact substring copied verbatim from file_read output.`;
            return JSON.stringify({
                success: true,
                ...(inserted ? { commentId: comment.id } : {}),
                ...(existing?.id ? { existingCommentId: existing.id } : {}),
                page: effectivePage,
                located: Boolean(located),
                totalComments: updated.length,
                message: actionMsg,
            });
        } catch (error: any) {
            return `Error saving annotation: ${String(error?.message ?? error)}`;
        }
    },
});

// ─── Tool 3: pdf_remove_comment ──────────────────────────────────────────────
registerTool({
    definition: {
        name: 'pdf_remove_comment',
        description: `Remove a specific annotation from a PDF file by its comment ID. Use pdf_list_comments first to get the IDs of existing annotations. You can only remove annotations you added (author="agent").`,
        parameters: {
            type: 'object',
            properties: {
                path: {
                    type: 'string',
                    description: 'The PDF file path (e.g. "docs/paper.pdf").',
                },
                comment_id: {
                    type: 'string',
                    description: 'The unique identifier of the annotation to remove (from pdf_list_comments output).',
                },
            },
            required: ['path', 'comment_id'],
        },
    },
    mode: 'server',
    execute: async (args, signal) => {
        void signal;
        const filePath = String(args.path ?? '');
        const commentId = String(args.comment_id ?? '');

        if (!filePath.trim()) return 'Error: path is required';
        if (!/\.pdf$/i.test(filePath)) return `Error: "${filePath}" is not a PDF file`;
        if (!commentId.trim()) return 'Error: comment_id is required';

        try {
            validatePathSafe(filePath);
        } catch {
            return `Error: invalid path "${filePath}"`;
        }

        try {
            const result = await enqueueWrite(filePath, async () => {
                const current = await readSidecar(filePath);
                const target = current.find((c: any) => c?.id === commentId);
                if (!target) {
                    return { removed: false, reason: 'comment not found', total: current.length };
                }
                if (target.author !== 'agent') {
                    return { removed: false, reason: `comment is from "${target.author}", not "agent" (you can only remove annotations you added)`, total: current.length };
                }
                const next = current.filter((c: any) => c.id !== commentId);
                await writeSidecar(filePath, next);
                return { removed: true, reason: 'ok', total: next.length };
            });
            if (!result.removed) {
                return JSON.stringify({ success: false, ...result });
            }
            return JSON.stringify({ success: true, ...result });
        } catch (error: any) {
            return `Error removing annotation: ${String(error?.message ?? error)}`;
        }
    },
});
