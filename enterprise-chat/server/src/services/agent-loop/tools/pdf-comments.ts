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
 * - pdf_add_comments: add one or several annotations with author='agent'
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

/** Max annotations per pdf_add_comments call (keeps a single tool call from stalling on pathological batches). */
const MAX_BATCH_COMMENTS = 20;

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
  /** Offset of each character within its item's own string (-1 for synthetic inter-item spaces). */
  charRaw: number[];
  items: any[];
  transform: number[];
  width: number;
  height: number;
  /** Per-font metrics from getTextContent styles (ascent/descent, per em). */
  styles: Record<string, any>;
  /** Per-font glyph advance widths (font units, 1000/em); filled by enrichGlyphWidths. */
  fontWidths?: Map<string, FontWidths>;
}

/** Glyph advance widths of one font: modal width per char + the average for unknown chars. */
interface FontWidths {
  charW: Map<string, number>;
  avg: number;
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
    const charRaw: number[] = [];
    let prevSpace = false;
    items.forEach((item, index) => {
      const str = item.str || '';
      let rawOffset = 0;
      for (const ch of str) {
        const isSpace = /\s/.test(ch);
        if (isSpace) {
          if (prevSpace) {
            rawOffset += ch.length;
            continue;
          }
          text += ' ';
          charItem.push(index);
          charRaw.push(rawOffset);
          prevSpace = true;
        } else {
          text += ch;
          // One map entry per UTF-16 unit: astral code points (math glyphs
          // like 𝑥) add 2 units to text but were pushed as one entry, which
          // desynchronized every charItem[charIndex] lookup after them. The
          // second unit maps to rawOffset + 1 so glyph-width interpolation
          // still covers the whole code point.
          for (let unit = 0; unit < ch.length; unit += 1) {
            charItem.push(index);
            charRaw.push(rawOffset + unit);
          }
          prevSpace = false;
        }
        rawOffset += ch.length;
      }
      if (item.hasEOL && !prevSpace) {
        // Synthetic line-break space: not a real glyph of the item, so mark it
        // with -1 to keep it out of sub-item highlight windows.
        text += ' ';
        charItem.push(index);
        charRaw.push(-1);
        prevSpace = true;
      }
    });
    page.cleanup?.();
    if (!text.trim()) return null;
    return {
      text,
      charItem,
      charRaw,
      items,
      transform: viewport.transform,
      width: viewport.width,
      height: viewport.height,
      styles: (content as any).styles || {},
    };
  } catch {
    return null;
  }
}

/**
 * Build per-font glyph advance widths for a page from the operator list, so
 * highlight rects interpolate by real glyph metrics instead of character
 * counts (setFont carries the same font ids as textContent items). Best
 * effort: on failure the index stays unenriched and rectsForRange falls back
 * to equal-split interpolation.
 */
async function enrichGlyphWidths(doc: any, pdfjsLib: any, pageNumber: number, index: PageTextIndex): Promise<void> {
  if (index.fontWidths) return;
  try {
    const OPS = pdfjsLib.OPS;
    const page = await doc.getPage(pageNumber);
    const opList = await page.getOperatorList();
    const { fnArray, argsArray } = opList;
    const perFont = new Map<string, Map<string, number[]>>();
    let font = '';
    for (let i = 0; i < fnArray.length; i += 1) {
      const fn = fnArray[i];
      if (fn === OPS.setFont) {
        font = String(argsArray[i]?.[0] ?? '');
        continue;
      }
      if (fn !== OPS.showText && fn !== OPS.showSpacedText) continue;
      const arg = argsArray[i];
      const glyphs = Array.isArray(arg?.[0]) ? arg[0] : arg;
      if (!Array.isArray(glyphs)) continue;
      let bucket = perFont.get(font);
      if (!bucket) {
        bucket = new Map();
        perFont.set(font, bucket);
      }
      for (const glyph of glyphs) {
        const width = Number(glyph?.width);
        const uni = typeof glyph?.unicode === 'string' ? glyph.unicode : '';
        if (!(width > 0) || !uni) continue;
        for (const ch of uni.normalize('NFKC')) {
          const list = bucket.get(ch);
          if (list) list.push(width);
          else bucket.set(ch, [width]);
        }
      }
    }
    page.cleanup?.();
    const fontWidths = new Map<string, FontWidths>();
    for (const [name, bucket] of perFont) {
      if (!bucket.size) continue;
      const charW = new Map<string, number>();
      let sum = 0;
      for (const [ch, list] of bucket) {
        // Modal width: a char maps to one glyph of this font, so repeated
        // samples agree; the mode rejects stray TJ-adjusted values.
        const counts = new Map<number, number>();
        let best = 0;
        let bestN = 0;
        for (const w of list) {
          const n = (counts.get(w) || 0) + 1;
          counts.set(w, n);
          if (n > bestN) {
            bestN = n;
            best = w;
          }
        }
        charW.set(ch, best);
        sum += best;
      }
      fontWidths.set(name, { charW, avg: sum / charW.size });
    }
    if (fontWidths.size) index.fontWidths = fontWidths;
  } catch {
    // Keep the equal-split fallback.
  }
}

/** Punctuation + case folding for tolerant matching (curly quotes, dashes, NFKC ligatures/superscripts). */
function foldChar(ch: string): string {
    switch (ch) {
        case '’':
        case '‘':
            return "'";
        case '“':
        case '”':
            return '"';
        case '–':
        case '—':
            return '-';
        default:
            return ch.normalize('NFKC').toLowerCase();
    }
}

/** Folded match key: key[i] corresponds to text[map[i]] (NFKC expansion maps every folded char to the same source index). */
interface MatchKey {
    key: string;
    map: number[];
}

/**
 * Build a match key that ignores whitespace and hyphens and folds case/punctuation.
 * Dropping hyphens heals line-break de-hyphenation ("em- powers" vs a quoted
 * "empowers"); dropping whitespace heals spacing variance between text items;
 * NFKC + case folding heals ligatures (ﬁ vs fi) and small-caps extraction.
 */
function buildMatchKey(text: string): MatchKey {
    const chars: string[] = [];
    const map: number[] = [];
    for (let i = 0; i < text.length; i += 1) {
        for (const raw of text[i].normalize('NFKC')) {
            const ch = foldChar(raw);
            if (/\s/.test(ch) || ch === '-') continue;
            chars.push(ch);
            map.push(i);
        }
    }
    return { key: chars.join(''), map };
}

/** Key-space quote search with the same prefix/suffix disambiguation as findQuoteRange; maps hits back to original text positions. */
function findQuoteRangeInKey(
    matchKey: MatchKey,
    quote: string,
    prefix?: string,
    suffix?: string,
): { start: number; end: number } | null {
    const { key, map } = matchKey;
    const quoteKey = buildMatchKey(quote).key;
    if (!quoteKey) return null;
    const prefixKey = prefix ? buildMatchKey(prefix).key : '';
    const suffixKey = suffix ? buildMatchKey(suffix).key : '';

    let kStart = -1;
    if (prefixKey) {
        const prefixIdx = key.indexOf(prefixKey);
        if (prefixIdx >= 0) {
            kStart = key.indexOf(quoteKey, prefixIdx + prefixKey.length);
        }
    }
    if (kStart < 0 && suffixKey) {
        const suffixIdx = key.lastIndexOf(suffixKey);
        if (suffixIdx >= 0) {
            const candidate = key.lastIndexOf(quoteKey, suffixIdx);
            if (candidate >= 0) kStart = candidate;
        }
    }
    if (kStart < 0) kStart = key.indexOf(quoteKey);
    if (kStart < 0 || kStart >= map.length) return null;
    const kEnd = Math.min(key.length, kStart + quoteKey.length);
    return { start: map[kStart], end: map[kEnd - 1] + 1 };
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
  if (start < 0) {
    // Tolerant fallback: folded, whitespace/hyphen-insensitive matching.
    return findQuoteRangeInKey(buildMatchKey(text), quote, prefix, suffix);
  }
  return { start, end: Math.min(text.length, start + normalizedQuote.length) };
}

/**
 * Fractions of the item advance width at the start/end of the covered char
 * window. With per-font glyph widths (enrichGlyphWidths) the interpolation
 * follows real glyph advances; otherwise chars split the width equally.
 */
function matchedFractions(
  index: PageTextIndex,
  item: any,
  firstRaw: number,
  lastRaw: number,
): { startFrac: number; endFrac: number } {
  const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
  const str = String(item.str || '');
  const strLen = Math.max(1, str.length);
  const fw = index.fontWidths?.get(item.fontName);
  if (!fw) {
    return { startFrac: clamp01(firstRaw / strLen), endFrac: clamp01(lastRaw / strLen) };
  }
  // Per UTF-16 unit weight: glyph advance distributed over its normalized chars.
  const weights: number[] = [];
  for (let i = 0; i < str.length; ) {
    const cp = String.fromCodePoint(str.codePointAt(i)!);
    // Space glyphs carry no advance in the operator list (word spacing), so
    // fall back to a typical serif space; other unknown chars use the font avg.
    const w = fw.charW.get(cp) ?? (cp === ' ' ? 250 : fw.avg);
    const perUnit = w / cp.length;
    for (let j = 0; j < cp.length; j += 1) weights.push(perUnit);
    i += cp.length;
  }
  const total = weights.reduce((a, b) => a + b, 0);
  if (!(total > 0)) {
    return { startFrac: clamp01(firstRaw / strLen), endFrac: clamp01(lastRaw / strLen) };
  }
  const first = Math.min(firstRaw, weights.length);
  const last = Math.min(lastRaw, weights.length);
  let cum = 0;
  const cumAt: number[] = [];
  for (const w of weights) {
    cumAt.push(cum);
    cum += w;
  }
  const startFrac = clamp01(cumAt[first] / total);
  const endFrac = clamp01((last >= weights.length ? total : cumAt[last]) / total);
  return { startFrac, endFrac: Math.max(startFrac, endFrac) };
}

/** Convert the matched char range into ratio-coordinate rects (adjacent items on the same line merge into one highlight). */
function rectsForRange(
  pdfjsLib: any,
  index: PageTextIndex,
  range: { start: number; end: number },
): PdfRect[] {
  // Per-item covered window of its own string, so the highlight starts/ends
  // inside the item instead of covering the whole line when the quote only
  // matches part of it (PDF items are often entire lines).
  const itemSpan = new Map<number, { first: number; last: number }>();
  for (let i = range.start; i < range.end; i += 1) {
    const itemIndex = index.charItem[i];
    const rawOffset = index.charRaw[i];
    if (typeof itemIndex !== 'number' || typeof rawOffset !== 'number' || rawOffset < 0) continue;
    const span = itemSpan.get(itemIndex);
    if (!span) {
      itemSpan.set(itemIndex, { first: rawOffset, last: rawOffset + 1 });
    } else {
      span.first = Math.min(span.first, rawOffset);
      span.last = Math.max(span.last, rawOffset + 1);
    }
  }
  if (itemSpan.size === 0) return [];

  const rects: PdfRect[] = [];
  for (const itemIndex of [...itemSpan.keys()].sort((a, b) => a - b)) {
    const item = index.items[itemIndex];
    if (!item?.transform) continue;
    const tx = pdfjsLib.Util.transform(index.transform, item.transform);
    const fontHeight = Math.hypot(tx[2], tx[3]) || Math.abs(Number(item.height) || 0) || 10;
    const itemWidth = Math.abs(Number(item.width) || 0);
    if (!(itemWidth > 0) || !(fontHeight > 0)) continue;
    // Interpolate the matched window across the item advance width using real
    // glyph advances when enrichGlyphWidths succeeded (exact for CJK and
    // proportional fonts alike); falls back to equal char split.
    const { first: firstRaw, last: lastRaw } = itemSpan.get(itemIndex)!;
    const { startFrac, endFrac } = matchedFractions(index, item, firstRaw, lastRaw);
    // tx[5] is the baseline: box the real glyph ascent/descent of the item's
    // font when known, else the generic ~0.82/0.18 baseline split.
    const style = index.styles?.[item.fontName];
    const ascent = Number(style?.ascent);
    const descent = Number(style?.descent);
    const fontBox = Number.isFinite(ascent) && ascent > 0 && ascent < 1.5
      && Number.isFinite(descent) && descent >= -1 && descent < 0;
    const left = tx[4] + itemWidth * startFrac;
    const top = fontBox ? tx[5] - fontHeight * ascent : tx[5] - fontHeight * 0.82;
    const rectHeight = fontBox ? fontHeight * (ascent - descent) : fontHeight;
    const rect: PdfRect = {
      x: left / index.width,
      y: top / index.height,
      w: (itemWidth * (endFrac - startFrac)) / index.width,
      h: rectHeight / index.height,
    };
    // Clamp to page bounds
    rect.x = Math.max(0, Math.min(1, rect.x));
    rect.y = Math.max(0, Math.min(1, rect.y));
    rect.w = Math.max(0, Math.min(1 - rect.x, rect.w));
    rect.h = Math.max(0, Math.min(1 - rect.y, rect.h));
    if (rect.w <= 0.001 || rect.h <= 0.001) continue;

    const last = rects[rects.length - 1];
    const sameLine = last && Math.abs(last.y - rect.y) < 0.012;
    // Merge also on slight overlap: formula items carry negative kerning, so
    // adjacent item boxes can overlap instead of leaving a gap.
    const adjacent = last && rect.x - (last.x + last.w) < 0.02;
    if (sameLine && adjacent) {
      last.w = Math.max(last.w, rect.x + rect.w - last.x);
    } else {
      rects.push(rect);
    }
  }
  return rects;
}

/** Open a PDF with pdfjs (import + parse); returns null when either fails. */
async function openPdfDocument(absPdfPath: string): Promise<{ pdfjsLib: any; doc: any } | null> {
  let pdfjsLib: any;
  try {
    pdfjsLib = await _esmImport('pdfjs-dist/legacy/build/pdf.mjs');
  } catch {
    return null;
  }
  try {
    const data = new Uint8Array(await fs.readFile(absPdfPath));
    const standardFontDataUrl = getStandardFontDataUrl();
    const doc = await pdfjsLib.getDocument({
      data,
      useSystemFonts: false,
      ...(standardFontDataUrl ? { standardFontDataUrl } : {}),
    }).promise;
    return { pdfjsLib, doc };
  } catch {
    return null;
  }
}

/**
 * Locate the quote and produce ratio coordinates.
 *
 * Checks the given page first; when not found, scans other pages (the model
 * occasionally passes a wrong page number) and returns the real page on hit.
 * Returns null when the quote is nowhere in the PDF (usually the model
 * paraphrased or rewrote the original text).
 */
async function locateQuoteInDoc(
  pdfjsLib: any,
  doc: any,
  pageNumber: number,
  quote: string,
  prefix?: string,
  suffix?: string,
): Promise<{ page: number; rects: PdfRect[]; corrected: boolean } | null> {
  try {
    const target = await loadPageTextIndex(doc, pdfjsLib, pageNumber);
    if (target) {
      const range = findQuoteRange(target.text, quote, prefix, suffix);
      if (range) {
        await enrichGlyphWidths(doc, pdfjsLib, pageNumber, target);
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
      await enrichGlyphWidths(doc, pdfjsLib, page, index);
      const rects = rectsForRange(pdfjsLib, index, range);
      if (rects.length > 0) return { page, rects, corrected: true };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Page-text snippets around the quote's most distinctive words, used in the
 * pdf_add_comments failure message so the model can pick a correct exact
 * substring in a single retry instead of guessing.
 */
async function getQuoteHintsInDoc(
  pdfjsLib: any,
  doc: any,
  pageNumber: number,
  quote: string,
): Promise<string[]> {
  try {
    const index = await loadPageTextIndex(doc, pdfjsLib, pageNumber);
    if (!index) return [];
    const lower = index.text.toLowerCase();
    // Distinctive words first: longest words are the least likely to appear
    // by accident elsewhere on the page.
    const words = [...new Set(
      normalizeWhitespace(quote.toLowerCase()).split(' ')
        .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ''))
        .filter((w) => w.length >= 6),
    )].sort((a, b) => b.length - a.length);
    const snippets: string[] = [];
    for (const word of words) {
      let at = lower.indexOf(word);
      while (at >= 0 && snippets.length < 2) {
        const start = Math.max(0, at - 60);
        const snippet = index.text.slice(start, at + quote.length + 60).trim();
        if (snippet && !snippets.some((s) => s.includes(snippet))) {
          snippets.push(`…${snippet}…`);
        }
        at = lower.indexOf(word, at + word.length);
      }
      if (snippets.length >= 2) break;
    }
    return snippets;
  } catch {
    return [];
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

// ─── Tool 2: pdf_add_comments ───────────────────────────────────────────────
registerTool({
    definition: {
        name: 'pdf_add_comments',
        description: `Add AI-generated annotations to a PDF file (one item per annotation; pass several items to add them in a single call - the PDF is parsed once instead of once per annotation). Each annotation is rendered as a blue highlight in the user's preview. Every item requires page (1-indexed) and quote (copied VERBATIM from the file_read output - do not paraphrase, translate, or fix typos) and body (the annotation text). Optional prefix/suffix disambiguate repeated text. The result reports per-item "located" status: items whose quote was not found are saved without a highlight and include the closest matching page text so you can correct the quote; duplicates (same page + quote + body) are skipped. Do NOT delete and re-add annotations. Max ${MAX_BATCH_COMMENTS} items per call.`,
        parameters: {
            type: 'object',
            properties: {
                path: {
                    type: 'string',
                    description: 'The PDF file path (e.g. "docs/paper.pdf").',
                },
                comments: {
                    type: 'array',
                    minItems: 1,
                    maxItems: MAX_BATCH_COMMENTS,
                    description: 'Annotations to add.',
                    items: {
                        type: 'object',
                        properties: {
                            page: {
                                type: 'number',
                                description: 'Page number (1-indexed).',
                                minimum: 1,
                            },
                            quote: {
                                type: 'string',
                                description: 'The exact text to annotate (copy verbatim from the PDF text).',
                            },
                            body: {
                                type: 'string',
                                description: 'Your annotation text (what you want to say about this passage).',
                            },
                            prefix: {
                                type: 'string',
                                description: 'Optional. A few words BEFORE the quote to disambiguate repeated text.',
                            },
                            suffix: {
                                type: 'string',
                                description: 'Optional. A few words AFTER the quote to disambiguate.',
                            },
                        },
                        required: ['page', 'quote', 'body'],
                    },
                },
            },
            required: ['path', 'comments'],
        },
    },
    mode: 'server',
    execute: async (args, signal) => {
        void signal;
        const filePath = String(args.path ?? '');
        if (!filePath.trim()) return 'Error: path is required';
        if (!/\.pdf$/i.test(filePath)) return `Error: "${filePath}" is not a PDF file`;

        try {
            validatePathSafe(filePath);
        } catch {
            return `Error: invalid path "${filePath}"`;
        }

        let absPdfPath: string;
        try {
            absPdfPath = validatePathSafe(filePath);
            await fs.access(absPdfPath);
        } catch {
            return `Error: PDF file not found at "${filePath}". Make sure the file exists in the project.`;
        }

        const rawItems: any[] = Array.isArray(args.comments) ? args.comments : [];
        if (rawItems.length === 0) return 'Error: comments array is required';
        const items = rawItems.slice(0, MAX_BATCH_COMMENTS);

        // Validate every item up front so one bad entry does not discard the batch silently
        const validationErrors: string[] = [];
        items.forEach((item, i) => {
            const page = Number(item?.page);
            const quote = String(item?.quote ?? '');
            const body = String(item?.body ?? '');
            if (!Number.isInteger(page) || page < 1) validationErrors.push(`#${i + 1}: page must be a positive integer`);
            else if (!quote.trim()) validationErrors.push(`#${i + 1}: quote is required`);
            else if (!body.trim()) validationErrors.push(`#${i + 1}: body is required`);
            else if (quote.length < 4) validationErrors.push(`#${i + 1}: quote is too short (min 4 chars)`);
            else if (quote.length > 1000) validationErrors.push(`#${i + 1}: quote is too long (max 1000 chars)`);
        });
        if (validationErrors.length > 0) {
            return `Error: invalid comments (nothing was saved): ${validationErrors.join('; ')}${rawItems.length > MAX_BATCH_COMMENTS ? `. Only the first ${MAX_BATCH_COMMENTS} items are processed per call` : ''}`;
        }

        // Parse the PDF once and locate every quote against the open document
        const opened = await openPdfDocument(absPdfPath);
        if (!opened) {
            return `Error: failed to open PDF "${filePath}" (text extraction unavailable), nothing was saved`;
        }
        const results: any[] = [];
        const newComments: any[] = [];
        try {
            for (let i = 0; i < items.length; i += 1) {
                const item = items[i];
                const page = Number(item.page);
                const quote = String(item.quote).trim();
                const body = String(item.body).trim();
                const prefix = item.prefix ? String(item.prefix) : undefined;
                const suffix = item.suffix ? String(item.suffix) : undefined;

                const located = await locateQuoteInDoc(opened.pdfjsLib, opened.doc, page, quote, prefix, suffix);
                const effectivePage = located?.page ?? page;
                const comment = {
                    id: randomUUID(),
                    page: effectivePage,
                    rects: located?.rects ?? [],
                    quote,
                    prefix: prefix?.trim(),
                    suffix: suffix?.trim(),
                    body,
                    author: 'agent' as const,
                    createdAt: new Date().toISOString(),
                };
                newComments.push(comment);
                const itemResult: any = { index: i, page: effectivePage, located: Boolean(located) };
                if (located?.corrected) itemResult.note = `the quote is actually on page ${effectivePage}, not page ${page}`;
                if (!located) {
                    const hints = await getQuoteHintsInDoc(opened.pdfjsLib, opened.doc, effectivePage, quote);
                    itemResult.message = hints.length
                        ? `Quote not found - saved without highlight. Closest text on page ${effectivePage}: ${hints.join(' | ')}`
                        : 'Quote not found - saved without highlight. Re-read the page with file_read for an exact substring.';
                }
                results.push(itemResult);
            }
        } finally {
            await opened.doc.destroy?.();
        }

        try {
            const updated = await enqueueWrite(filePath, async () => {
                const current = await readSidecar(filePath);
                const next = [...current];
                for (const comment of newComments) {
                    const duplicate = next.some((c: any) =>
                        c?.author === 'agent'
                        && c.page === comment.page
                        && c.quote === comment.quote
                        && c.body === comment.body
                    );
                    if (!duplicate) next.push(comment);
                    else results[newComments.indexOf(comment)].duplicate = true;
                }
                await writeSidecar(filePath, next);
                return next;
            });
            const added = results.filter((r) => !r.duplicate).length;
            return JSON.stringify({
                success: true,
                added,
                skippedDuplicates: results.length - added,
                totalComments: updated.length,
                results,
            });
        } catch (error: any) {
            return `Error saving annotations: ${String(error?.message ?? error)}`;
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
