import { getProjectFileService } from 'chat-list/service/file';

/**
 * Persistence convention for PDF comments.
 *
 * Each PDF maps to a sidecar JSON: `comments/<project-relative path>.json`
 * (`docs/paper.pdf` → `comments/docs/paper.pdf.json`); the mirrored directory
 * layout keeps same-named files in different dirs from clobbering each other.
 * Comment coords are ratios of page width/height (zoom-independent);
 * `quote` / `prefix` / `suffix` relocate the original text after content changes.
 */

/** Rect in ratios of page width/height (0~1). */
export interface PdfCommentRect {
    x: number;
    y: number;
    w: number;
    h: number;
}

/** Result of normalizing one selection (input for creating a comment). */
export interface PdfSelectionAnchor {
    /** Page number, 1-based. */
    page: number;
    /** Ratio coords; may be empty for agent comments without DOM coords — generated dynamically at render time. */
    rects: PdfCommentRect[];
    quote: string;
    prefix?: string;
    suffix?: string;
}

export interface PdfComment extends PdfSelectionAnchor {
    id: string;
    body: string;
    author: 'me' | 'agent';
    createdAt: string;
    updatedAt?: string;
    resolved?: boolean;
    /** Semantic highlight color (color-coded by meaning for academic reading); falls back to a per-author default when unset. */
    color?: PdfHighlightColor;
}

/** Semantic highlight colors for user comments: yellow=key point / green=method / blue=data / red=questionable. */
export type PdfHighlightColor = 'yellow' | 'green' | 'blue' | 'red';

export const PDF_HIGHLIGHT_COLORS: readonly PdfHighlightColor[] = ['yellow', 'green', 'blue', 'red'];

/** Background classes for the highlight overlay (yellow matches the amber default of "my comments", blue the sky-blue agent default). */
export const PDF_HIGHLIGHT_BG: Record<PdfHighlightColor, string> = {
    yellow: 'bg-amber-200/30 hover:bg-amber-300/50',
    green: 'bg-emerald-200/30 hover:bg-emerald-300/50',
    blue: 'bg-sky-200/30 hover:bg-sky-300/50',
    red: 'bg-red-200/30 hover:bg-red-300/50',
};

/** Dot colors for the comment list, more saturated than the overlay background. */
export const PDF_HIGHLIGHT_DOT: Record<PdfHighlightColor, string> = {
    yellow: 'bg-amber-400',
    green: 'bg-emerald-400',
    blue: 'bg-sky-400',
    red: 'bg-red-400',
};

/** Swatch background classes for the color picker. */
export const PDF_HIGHLIGHT_SWATCH: Record<PdfHighlightColor, string> = {
    yellow: 'bg-amber-300',
    green: 'bg-emerald-300',
    blue: 'bg-sky-300',
    red: 'bg-red-300',
};

/** Get a comment's highlight color; unset/invalid values fall back to the author's default. */
export function commentHighlightColor(comment: Pick<PdfComment, 'author' | 'color'>): PdfHighlightColor {
    if (comment.color && PDF_HIGHLIGHT_COLORS.includes(comment.color)) return comment.color;
    return comment.author === 'agent' ? 'blue' : 'yellow';
}

interface PdfCommentFile {
    version: 1;
    file: string;
    updatedAt: string;
    comments: PdfComment[];
}

const COMMENTS_DIR = 'comments';

function normalizeFilePath(filePath: string): string {
    return (filePath || '').split('?')[0].split('#')[0].replace(/^\/+/, '');
}

/** `docs/paper.pdf` → `comments/docs/paper.pdf.json` */
export function pdfCommentsPath(filePath: string): string {
    const clean = normalizeFilePath(filePath);
    return clean ? `${COMMENTS_DIR}/${clean}.json` : '';
}

/** On-disk path for the exported Markdown: same dir/name as the comment sidecar, with a `.md` extension. */
export function pdfCommentsExportPath(filePath: string): string {
    const clean = normalizeFilePath(filePath);
    return clean ? `${COMMENTS_DIR}/${clean}.md` : '';
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

function toRect(value: any): PdfCommentRect | null {
    const x = Number(value?.x);
    const y = Number(value?.y);
    const w = Number(value?.w);
    const h = Number(value?.h);
    if (![x, y, w, h].every(Number.isFinite)) return null;
    const rect: PdfCommentRect = { x: clamp01(x), y: clamp01(y), w: clamp01(w), h: clamp01(h) };
    if (rect.x + rect.w > 1) rect.w = 1 - rect.x;
    if (rect.y + rect.h > 1) rect.h = 1 - rect.y;
    if (rect.w <= 0 || rect.h <= 0) return null;
    return rect;
}

function normalizeComment(value: any): PdfComment | null {
    if (!value || typeof value !== 'object') return null;
    const id = typeof value.id === 'string' ? value.id : '';
    const page = Number(value.page);
    const body = typeof value.body === 'string' ? value.body : '';
    const quote = typeof value.quote === 'string' ? value.quote : '';
    const rawRects: any[] = Array.isArray(value.rects) ? value.rects : [];
    const rects = rawRects
        .map((rect: any) => toRect(rect))
        .filter((rect: PdfCommentRect | null): rect is PdfCommentRect => rect !== null);
    // rects may be empty: agent comments are written server-side without DOM coords; the frontend generates them from quote at render time
    if (!id || !Number.isInteger(page) || page < 1 || !quote) return null;
    return {
        id,
        page,
        rects,
        quote,
        prefix: typeof value.prefix === 'string' ? value.prefix : undefined,
        suffix: typeof value.suffix === 'string' ? value.suffix : undefined,
        body,
        author: value.author === 'agent' ? 'agent' : 'me',
        color: PDF_HIGHLIGHT_COLORS.includes(value.color) ? value.color : undefined,
        createdAt: typeof value.createdAt === 'string' ? value.createdAt : new Date().toISOString(),
        updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : undefined,
        resolved: Boolean(value.resolved),
    };
}

/** Read and parse the sidecar; throws when missing or corrupt. */
async function readPdfCommentsCore(filePath: string): Promise<PdfComment[]> {
    const path = pdfCommentsPath(filePath);
    if (!path) return [];
    const text = await getProjectFileService().readText(path);
    if (!text || !text.trim()) return [];
    const parsed = JSON.parse(text);
    const raw: any[] = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.comments) ? parsed.comments : [];
    return raw
        .map((value: any) => normalizeComment(value))
        .filter((comment: PdfComment | null): comment is PdfComment => comment !== null);
}

/** Read comments for the current PDF; missing/corrupt sidecar is treated as "no comments". */
export async function readPdfComments(filePath: string): Promise<PdfComment[]> {
    try {
        return await readPdfCommentsCore(filePath);
    } catch {
        return [];
    }
}

/**
 * Strict read: returns null on failure (distinct from the empty array meaning
 * "no comments"). Used by polling refresh so a failed read doesn't wipe
 * comments already shown on screen.
 */
export async function tryReadPdfComments(filePath: string): Promise<PdfComment[] | null> {
    try {
        return await readPdfCommentsCore(filePath);
    } catch {
        return null;
    }
}

async function writePdfComments(filePath: string, comments: PdfComment[]): Promise<void> {
    const path = pdfCommentsPath(filePath);
    if (!path) return;
    const payload: PdfCommentFile = {
        version: 1,
        file: normalizeFilePath(filePath),
        updatedAt: new Date().toISOString(),
        comments,
    };
    await getProjectFileService().writeText(path, JSON.stringify(payload, null, 2));
}

/**
 * Serialize writes per file: read the latest state then merge, so two comments
 * saved nearly simultaneously don't overwrite each other (one Promise chain
 * per path).
 */
const writeChains = new Map<string, Promise<unknown>>();

function enqueue<T>(path: string, task: () => Promise<T>): Promise<T> {
    const previous = writeChains.get(path) ?? Promise.resolve();
    const next = previous.then(task, task);
    writeChains.set(path, next.catch(() => undefined));
    return next;
}

/** Add or update a comment; returns the full list after the write. */
export function savePdfComment(filePath: string, comment: PdfComment): Promise<PdfComment[]> {
    const path = pdfCommentsPath(filePath);
    if (!path) return Promise.resolve([]);
    return enqueue(path, async () => {
        const current = await readPdfComments(filePath);
        const exists = current.some((item) => item.id === comment.id);
        const next = exists
            ? current.map((item) => (item.id === comment.id
                ? { ...item, ...comment, updatedAt: comment.updatedAt || new Date().toISOString() }
                : item))
            : [...current, comment];
        await writePdfComments(filePath, next);
        return next;
    });
}

/** Remove a comment; returns the full list after the write. */
export function removePdfComment(filePath: string, id: string): Promise<PdfComment[]> {
    const path = pdfCommentsPath(filePath);
    if (!path) return Promise.resolve([]);
    return enqueue(path, async () => {
        const current = await readPdfComments(filePath);
        const next = current.filter((item) => item.id !== id);
        await writePdfComments(filePath, next);
        return next;
    });
}
