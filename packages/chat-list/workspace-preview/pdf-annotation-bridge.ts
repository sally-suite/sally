import type { PdfCommentRect, PdfSelectionAnchor } from 'chat-list/workspace-preview/pdf-comments';

/**
 * Runtime bridge for PDF annotations:
 * - The annotation layer inside the preview panel registers the "current annotatable
 *   target"; the global selection toolbar uses it to show the "Annotate" entry.
 * - Normalizes a browser selection into page number + ratio coords for comment storage.
 * - Locates `quote` (+ prefix/suffix) in the textLayer and generates dynamic rects
 *   (fallback for agent comments without DOM coords).
 */

/** Quick AI actions available for a text selection. */
export type PdfQuickActionKind = 'explain' | 'translate' | 'summarize';

/** Extra options for a selection quick action. */
export interface PdfQuickActionOptions {
    /** Translation target language (a LANGUAGE_MAP value, e.g. zh-CN, en); defaults to the current UI language. */
    targetLanguage?: string;
}

export interface PdfAnnotationTarget {
    /** PDF currently previewed (project-relative path). */
    filePath: string;
    /** Create a comment from the selection (opens the comment editor). */
    annotateSelection: (anchor: PdfSelectionAnchor) => void;
    /**
     * Quick AI actions on a selection (explain / translate / summarize): the annotation
     * layer builds the prompt from the selection and sends it to the agent, which writes
     * results back as comments via pdf_add_comment. Hide the toolbar entry when unset.
     */
    quickAction?: (anchor: PdfSelectionAnchor, action: PdfQuickActionKind, options?: PdfQuickActionOptions) => void;
}

let activeTarget: PdfAnnotationTarget | null = null;

export function setPdfAnnotationTarget(target: PdfAnnotationTarget): void {
    activeTarget = target;
}

export function clearPdfAnnotationTarget(filePath?: string): void {
    if (!filePath || activeTarget?.filePath === filePath) {
        activeTarget = null;
    }
}

export function getPdfAnnotationTarget(): PdfAnnotationTarget | null {
    return activeTarget;
}

/**
 * PDF page container selector: `@file-viewer` renders `.page[data-page-number]`,
 * while the built-in `PdfRenderer` (used by some builds) only sets `data-page-number`,
 * so match by attribute alone.
 */
export function pdfPageSelector(page: number): string {
    return `[data-page-number="${page}"]`;
}

/**
 * Collect shadowRoots within scope (including the one scope itself lives in).
 *
 * `@file-viewer` renders the whole viewer into shadow DOM (host is
 * `.sally-file-viewer-body`): page elements and textLayer live in the shadow
 * tree, which light-DOM `querySelector`/`closest` cannot pierce.
 */
export function collectShadowRoots(scope: Element | null | undefined): ShadowRoot[] {
    if (!scope) return [];
    const roots: ShadowRoot[] = [];
    const ownRoot = scope.getRootNode();
    if (ownRoot instanceof ShadowRoot) roots.push(ownRoot);
    scope.querySelectorAll('*').forEach((element) => {
        const shadowRoot = (element as Element & { shadowRoot?: ShadowRoot | null }).shadowRoot;
        if (shadowRoot) roots.push(shadowRoot);
    });
    return roots;
}

/** Find the page element for `page` in the container (pierces one level of shadow DOM). */
export function findPdfPage(root: Element | null | undefined, page: number): HTMLElement | null {
    if (!root) return null;
    const selector = pdfPageSelector(page);
    const direct = root.querySelector<HTMLElement>(selector);
    if (direct) return direct;
    for (const shadowRoot of collectShadowRoots(root)) {
        const found = shadowRoot.querySelector<HTMLElement>(selector);
        if (found) return found;
    }
    return null;
}

/**
 * Normalize whitespace: collapse runs of whitespace (spaces, newlines, tabs) into a
 * single space and trim. textLayer line breaks / extra spaces may differ from the
 * original text, so normalize before matching quotes.
 */
function normalizeWhitespace(text: string | undefined | null): string {
    return (text || '').replace(/\s+/g, ' ').trim();
}

/** A textLayer span and its on-screen rect. */
interface SpanEntry {
    text: string;
    rect: DOMRect;
}

/**
 * Join span texts with the given separator, recording the owning span index per char.
 *
 * textLayer segments by text item: adjacent English spans often lack space chars
 * (positioned layout), and Chinese never has them. No single join style matches
 * every document, so callers try `''` and `' '` in turn.
 */
function buildTextIndex(spans: SpanEntry[], joiner: '' | ' '): { text: string; charSpan: number[] } {
    let text = '';
    const charSpan: number[] = [];
    spans.forEach((span, index) => {
        if (joiner && text) {
            text += joiner;
            charSpan.push(index);
        }
        for (const ch of span.text) {
            text += ch;
            charSpan.push(index);
        }
    });
    return { text, charSpan };
}

/** Locate `quote` in the joined text (prefix/suffix disambiguate repeated occurrences). */
function findQuoteRange(
    text: string,
    quote: string,
    prefix?: string,
    suffix?: string,
): { start: number; end: number } | null {
    const normalizedQuote = normalizeWhitespace(quote);
    const normalizedPrefix = normalizeWhitespace(prefix);
    const normalizedSuffix = normalizeWhitespace(suffix);
    if (!normalizedQuote) return null;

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

/** Mutable row rect (DOMRect fields are read-only, so copy into plain objects to merge). */
interface RowRect {
    left: number;
    top: number;
    right: number;
    bottom: number;
}

/** Merge rects on the same row that sit horizontally adjacent (otherwise one line shatters into multiple highlight blocks). */
function mergeRowRects(covered: DOMRect[]): RowRect[] {
    const merged: RowRect[] = [];
    for (const rect of covered) {
        const current: RowRect = {
            left: rect.left,
            top: rect.top,
            right: rect.right,
            bottom: rect.bottom,
        };
        if (merged.length === 0) {
            merged.push(current);
            continue;
        }
        const last = merged[merged.length - 1];
        const sameRow = Math.abs(last.top - current.top) < 20 && Math.abs(last.bottom - current.bottom) < 20;
        const close = current.left - last.right < 30;
        if (sameRow && close) {
            last.right = Math.max(last.right, current.right);
            last.top = Math.min(last.top, current.top);
            last.bottom = Math.max(last.bottom, current.bottom);
        } else {
            merged.push(current);
        }
    }
    return merged;
}

/**
 * Search the page textLayer for `quote` (plus optional prefix/suffix) and return
 * normalized ratio-coord rects; empty array when not found.
 *
 * Fallback for "server could not locate" cases (empty rects, e.g. legacy data or a
 * quote that differs from the PDF text); normally pdf_add_comment already computes
 * coords server-side.
 */
export function findQuoteRects(
    pageEl: Element | null | undefined,
    quote: string,
    prefix?: string,
    suffix?: string,
): PdfCommentRect[] {
    if (!pageEl || !quote.trim()) return [];
    const layer = pageEl.querySelector('.textLayer');
    if (!layer) return [];

    const pageRect = pageEl.getBoundingClientRect();
    if (pageRect.width <= 0 || pageRect.height <= 0) return [];

    // Collect text and rect from every span (empty spans hold no locatable text)
    const spans: SpanEntry[] = [];
    layer.querySelectorAll('span').forEach((span) => {
        const text = normalizeWhitespace(span.textContent);
        if (!text) return;
        const rect = span.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        spans.push({ text, rect });
    });
    if (spans.length === 0) return [];

    // Try both join styles: no separator (Chinese / positioned English) and space-joined (English across spans)
    for (const joiner of ['', ' '] as const) {
        const { text, charSpan } = buildTextIndex(spans, joiner);
        if (!text) continue;
        const range = findQuoteRange(text, quote, prefix, suffix);
        if (!range) continue;

        const covered: DOMRect[] = [];
        const seen = new Set<number>();
        for (let i = range.start; i < range.end; i += 1) {
            const spanIndex = charSpan[i];
            if (typeof spanIndex !== 'number' || seen.has(spanIndex)) continue;
            seen.add(spanIndex);
            covered.push(spans[spanIndex].rect);
        }
        if (covered.length === 0) continue;

        return mergeRowRects(covered)
            .map((rect) => {
                const x = Math.max(0, (rect.left - pageRect.left) / pageRect.width);
                const y = Math.max(0, (rect.top - pageRect.top) / pageRect.height);
                return {
                    x,
                    y,
                    w: Math.min(1 - x, (rect.right - rect.left) / pageRect.width),
                    h: Math.min(1 - y, (rect.bottom - rect.top) / pageRect.height),
                };
            })
            .filter((rect) => rect.w > 0 && rect.h > 0);
    }
    return [];
}

const TEXT_LAYER_SELECTOR = '.textLayer';
const CONTEXT_LENGTH = 40;

function toElement(node: Node | null): Element | null {
    if (!node) return null;
    return node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element);
}

/** Context around the selection text in the page textLayer, used to relocate it after content changes. */
function resolveContext(pageEl: Element, range: Range): { prefix?: string; suffix?: string } {
    const layer = pageEl.querySelector(TEXT_LAYER_SELECTOR);
    const full = layer?.textContent || '';
    if (!layer || !full) return {};
    try {
        const before = document.createRange();
        before.selectNodeContents(layer);
        before.setEnd(range.startContainer, range.startOffset);
        const start = Math.min(full.length, before.toString().length);
        const end = Math.min(full.length, start + range.toString().length);
        const prefix = full.slice(Math.max(0, start - CONTEXT_LENGTH), start).replace(/\s+/g, ' ').trim();
        const suffix = full.slice(end, end + CONTEXT_LENGTH).replace(/\s+/g, ' ').trim();
        return {
            prefix: prefix || undefined,
            suffix: suffix || undefined,
        };
    } catch {
        return {};
    }
}

/**
 * Normalize a selection into page-relative ratio coords.
 * Only selections inside a PDF page (`[data-page-number]`) resolve; cross-page
 * selections are clipped per page, keeping only the part visible on that page.
 */
function resolveSelectionAnchorCore(selection: Selection | null): PdfSelectionAnchor | null {
    // Don't bail on isCollapsed: Chromium falsely reports it for selections that still
    // carry text and usable ranges — retargeted document selections, and (observed in
    // Electron 32 / Chromium 128) even ShadowRoot.getSelection(). A genuinely collapsed
    // selection fails later at the rects/quote steps.
    if (!selection || selection.rangeCount === 0) return null;
    const range = selection.getRangeAt(0);
    const startEl = toElement(range.startContainer);
    const pageEl = startEl?.closest?.('[data-page-number]') as HTMLElement | null;
    if (!pageEl) return null;

    const page = parseInt(pageEl.getAttribute('data-page-number') || '', 10);
    const pageRect = pageEl.getBoundingClientRect();
    if (!Number.isInteger(page) || page < 1 || pageRect.width <= 0 || pageRect.height <= 0) return null;

    let clientRects = Array.from(range.getClientRects());
    if (clientRects.length === 0) {
        // Some Chromium builds report the selection as collapsed yet keep a valid range:
        // getClientRects comes back empty while the bounding rect is still usable.
        const bounding = range.getBoundingClientRect();
        if (bounding.width > 0 || bounding.height > 0) clientRects = [bounding];
    }
    const rects = clientRects
        .map((rect) => {
            const left = Math.max(rect.left, pageRect.left);
            const top = Math.max(rect.top, pageRect.top);
            const right = Math.min(rect.right, pageRect.right);
            const bottom = Math.min(rect.bottom, pageRect.bottom);
            const width = right - left;
            const height = bottom - top;
            if (width <= 0 || height <= 0) return null;
            return {
                x: (left - pageRect.left) / pageRect.width,
                y: (top - pageRect.top) / pageRect.height,
                w: width / pageRect.width,
                h: height / pageRect.height,
            };
        })
        .filter((rect): rect is PdfSelectionAnchor['rects'][number] => rect !== null);

    if (rects.length === 0) return null;

    const quote = (selection.toString() || '').replace(/\s+/g, ' ').trim();
    if (!quote) return null;

    return { page, rects, quote, ...resolveContext(pageEl, range) };
}

/**
 * Resolve a mouse selection into a PDF comment anchor.
 *
 * With `@file-viewer` the PDF renders inside shadow DOM; the document-level
 * Selection's boundaries get retargeted to the shadow host (no page element, no
 * client rects), so fall back to shadowRoot.getSelection() inside scope.
 *
 * @param selection document-level selection (the one captured on toolbar mouseup)
 * @param scope annotation host container holding the selection (`[data-pdf-annotation-host]`),
 *   used to locate its inner shadowRoot; omit to resolve light DOM only.
 */
export function resolvePdfSelectionAnchor(
    selection: Selection | null,
    scope?: Element | null,
): PdfSelectionAnchor | null {
    // Note: a selection retargeted to the shadow host falsely reports isCollapsed=true
    // but still yields text via toString(), so don't bail out early on isCollapsed;
    // let each candidate resolve (collapsed selections get no rects and return null).
    if (!selection || selection.rangeCount === 0) return null;
    const direct = resolveSelectionAnchorCore(selection);
    if (direct) return direct;

    const scopeElement = scope ?? null;
    if (scopeElement) {
        for (const shadowRoot of collectShadowRoots(scopeElement)) {
            const getSelection = (shadowRoot as ShadowRoot & {
                getSelection?: () => Selection | null;
            }).getSelection;
            if (typeof getSelection !== 'function') continue;
            let inner: Selection | null = null;
            try {
                inner = getSelection.call(shadowRoot);
            } catch {
                continue;
            }
            const resolved = resolveSelectionAnchorCore(inner);
            if (resolved) return resolved;
        }
    }
    return null;
}
