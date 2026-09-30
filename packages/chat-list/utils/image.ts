import { getProjectFileService } from "chat-list/service/file";
import { bufferToBase64 } from "./file";

/**
 * Unified image cache for all runtimes (browser / desktop / Office add-in).
 *
 * Storage strategy is decided at runtime by the availability of the virtual
 * project file service (`getProjectFileService`):
 *
 * - FS mode (desktop / add-in): images are written to the project filesystem
 *   and only the file path is persisted in session data (session JSON stays
 *   at bytes, not MB).
 * - Memory mode (browser, no file service): base64 is kept in memory and
 *   serialized into session data as before.
 *
 * `load()` accepts both formats so old sessions remain compatible.
 * Future object-storage backends can hook into `set()` as another strategy.
 */

export const hashString = (str: string): string => {
    let hash = 5381;
    for (let i = 0, len = str.length; i < len; i++) {
        hash = ((hash << 5) + hash) + str.charCodeAt(i);
        hash |= 0;
    }
    return Math.abs(hash).toString(36);
};

/** Decode a base64 string into bytes. Optionally decode only the first slice. */
const base64ToBytes = (base64: string, maxBytes?: number): Uint8Array => {
    // Trim to a whole 4-char group so the partial atob stays valid.
    let src = base64;
    if (maxBytes !== undefined) {
        const chars = Math.min(src.length, Math.ceil((maxBytes * 4) / 3) + 4);
        src = src.slice(0, chars - (chars % 4));
    }
    const binaryStr = atob(src);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
    }
    return bytes;
};

/** Parse image width/height directly from raw bytes (PNG / GIF / JPEG). */
const parseImageSize = (bytes: Uint8Array): { width: number; height: number } | null => {
    try {
        // PNG: signature(8) + IHDR length(4) + 'IHDR'(4) + width(4) + height(4)
        if (bytes.length >= 24 &&
            bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) {
            const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
            return { width: view.getUint32(16), height: view.getUint32(20) };
        }
        // GIF: 'GIF8' + version(4) + width(2, LE) + height(2, LE)
        if (bytes.length >= 10 &&
            bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
            return {
                width: bytes[6] | (bytes[7] << 8),
                height: bytes[8] | (bytes[9] << 8)
            };
        }
        // JPEG: scan markers for the first SOFn frame header
        if (bytes.length >= 4 && bytes[0] === 0xFF && bytes[1] === 0xD8) {
            let i = 2;
            while (i + 9 < bytes.length) {
                if (bytes[i] !== 0xFF) { i++; continue; }
                const marker = bytes[i + 1];
                // SOF0-SOF15 except DHT(C4), JPG(C8), DAC(CC)
                if (marker >= 0xC0 && marker <= 0xCF && marker !== 0xC4 && marker !== 0xC8 && marker !== 0xCC) {
                    const height = (bytes[i + 5] << 8) | bytes[i + 6];
                    const width = (bytes[i + 7] << 8) | bytes[i + 8];
                    return { width, height };
                }
                const len = (bytes[i + 2] << 8) | bytes[i + 3];
                i += 2 + len;
            }
        }
    } catch {
        // fall through
    }
    return null;
};

export const getImgSize = (
    base64Data: string
): Promise<{ width: number | string; height: number | string }> => {
    return new Promise((resolve, reject) => {
        if (!base64Data.startsWith('data:image')) {
            resolve({ width: 'auto', height: 'auto' });
            return;
        }
        const img = new Image();
        img.src = base64Data;
        img.onload = () => resolve({ width: img.width, height: img.height });
        img.onerror = (e) => reject(e);
    });
};

// ── Hashing ───────────────────────────────────────────────────────────

/**
 * Sampling hash: only hashes the head/tail chunks plus the total length,
 * so cost is O(1) regardless of image size (a full-string scan plus a
 * reversed copy caused visible jank on MB-sized images).
 *
 * The output format `${length}_${h1}_${h2}` must stay in sync with `load()`,
 * which reconstructs the hash from the persisted file name.
 */
const HASH_SAMPLE_SIZE = 8192;

const stripPrefix = (v: string): string => {
    if (v.includes(';base64,')) {
        return v.split(';base64,')[1] || v;
    }
    if (v.startsWith('data:')) {
        return v.split(',')[1] || v;
    }
    return v;
};

const makeHash = (value: string): string => {
    const raw = stripPrefix(value);
    let sample: string;
    if (raw.length <= HASH_SAMPLE_SIZE * 2) {
        sample = raw;
    } else {
        sample = raw.slice(0, HASH_SAMPLE_SIZE) + '\u0000' + raw.slice(-HASH_SAMPLE_SIZE);
    }
    const h1 = hashString(`${raw.length}|${sample}`);
    const h2 = hashString(`${sample.length}|${sample.split('').reverse().join('')}`);
    return `${raw.length}_${h1}_${h2}`;
};

// ── Caches ────────────────────────────────────────────────────────────
const IMAGE_DIR = 'images';

// Memory mode (browser): key → base64 data URI
const MEMORY_IMAGES = new Map<string, string>();
// FS mode: file path → file path (serialised into session JSON)
const KEY_TO_PATH = new Map<string, string>();
// Lazily-loaded base64 for FS-mode images (populated by load() prefetch)
const KEY_TO_BASE64 = new Map<string, string>();
// dedup: hash → key/path
const HASH_TO_KEY = new Map<string, string>();

// ── Lazy persistence queue ────────────────────────────────────────────
// setLazy() registers work here and returns a deterministic path
// immediately, so callers (e.g. selection events) never block on
// atob/decode/disk writes. Jobs are flushed off the critical path.
interface PendingImage {
    path: string;       // key returned to the caller
    value: string;      // base64 data URI
    promise: Promise<void>;
    resolve?: () => void;
}
const PENDING = new Map<string, PendingImage>();
let flushScheduled = false;

const scheduleIdle = (fn: () => void) => {
    const ric = (globalThis as any).requestIdleCallback;
    if (typeof ric === 'function') {
        ric(fn, { timeout: 2000 });
    } else {
        setTimeout(fn, 0);
    }
};

function processNextPending(): void {
    const entry = PENDING.entries().next();
    if (entry.done) {
        flushScheduled = false;
        return;
    }
    const [hash, job] = entry.value;
    PENDING.delete(hash);
    scheduleIdle(async () => {
        try {
            const svc = ensureService();
            if (svc) {
                // FS mode: decode once, parse dims from the header, write
                const raw = stripPrefix(job.value);
                const bytes = base64ToBytes(raw);
                try {
                    await svc.mkdir(IMAGE_DIR);
                } catch {
                    // Directory may already exist
                }
                await svc.writeBinary(job.path, bytes);
            } else {
                // Memory mode (browser): keep base64 in memory
                MEMORY_IMAGES.set(job.path.split('?')[0], job.value);
            }
        } catch (e) {
            console.error('[imageCache] lazy flush failed:', e);
        }
        job.resolve?.();
        processNextPending();
    });
}

/** Flush all lazily-registered images; resolves when everything is on disk. */
export function flushPendingImages(): Promise<void> {
    if (PENDING.size === 0) return Promise.resolve();
    const all = Promise.all([...PENDING.values()].map(p => p.promise));
    if (!flushScheduled) {
        flushScheduled = true;
        scheduleIdle(processNextPending);
    }
    return all;
}

function ensureService() {
    try {
        return getProjectFileService();
    } catch {
        return null;
    }
}

// 统一的 key 规范化：始终存储为完全编码的形式
const normalizeKey = (key: string): string => {
    try {
        // 先 decode 防止双重编码，再统一 encode
        return encodeURIComponent(decodeURIComponent(key));
    } catch {
        return encodeURIComponent(key);
    }
};

// 改为工厂函数，支持多实例、便于测试
export const createImageCache = () => {
    return {
        /**
         * Store a base64 image.
         *
         * With a project file service (desktop / add-in) the image is written
         * to the project filesystem and the file path is returned. Without
         * one (browser) the base64 is kept in memory and a hash key is
         * returned.
         *
         * @param value - base64 data URI string
         * @returns the key (file path in FS mode, hash key in memory mode)
         */
        set: async function (value: string): Promise<string> {
            const hash = makeHash(value);
            if (HASH_TO_KEY.has(hash)) {
                return HASH_TO_KEY.get(hash)!;
            }

            const svc = ensureService();
            if (svc) {
                const raw = stripPrefix(value);
                // Decode to bytes once; derive dimensions from the binary
                // header instead of fully decoding via `new Image()`.
                const bytes = base64ToBytes(raw);
                const size = parseImageSize(bytes);
                let width: number | string = size?.width ?? 'auto';
                let height: number | string = size?.height ?? 'auto';
                if (size === null) {
                    // Unknown format — fall back to the (rare) Image-based probe
                    try {
                        const s = await getImgSize(value);
                        width = s.width;
                        height = s.height;
                    } catch {
                        // keep 'auto'
                    }
                }

                const filePath = `${IMAGE_DIR}/${hash}_w_${width}_h_${height}.png`;
                try {
                    await svc.mkdir(IMAGE_DIR);
                } catch {
                    // Directory may already exist
                }
                await svc.writeBinary(filePath, bytes);

                // Deliberately do NOT cache the base64 payload in memory in
                // FS mode: get() reads lazily from the filesystem on demand.
                KEY_TO_PATH.set(filePath, filePath);
                HASH_TO_KEY.set(hash, filePath);
                return filePath;
            }

            // Memory mode (browser): keep base64 in memory
            const { width, height } = await getImgSize(value);
            const targetKey = `https://sally-image.app/${hash}.png?w=${encodeURIComponent(String(width))}&h=${encodeURIComponent(String(height))}`;
            MEMORY_IMAGES.set(targetKey.split('?')[0], value);
            HASH_TO_KEY.set(hash, targetKey);
            return targetKey;
        },

        /**
         * Lazily store a base64 image.
         *
         * Returns a deterministic file path immediately (hash-based, no
         * decode, no disk I/O), registers the actual persistence in a
         * background queue and starts flushing off the critical path.
         * Use `flushPendingImages()` to await completion (e.g. before
         * sending a message).
         */
        setLazy: function (value: string): string {
            const hash = makeHash(value);
            const existing = HASH_TO_KEY.get(hash);
            if (existing) return existing;

            const svc = ensureService();
            const key = svc
                ? `${IMAGE_DIR}/${hash}.png`
                : `https://sally-image.app/${hash}.png`;

            KEY_TO_PATH.set(key, key);
            HASH_TO_KEY.set(hash, key);

            let resolve: () => void;
            const promise = new Promise<void>((r) => { resolve = r; });
            PENDING.set(hash, { path: key, value, promise, resolve: resolve! });

            if (!flushScheduled) {
                flushScheduled = true;
                scheduleIdle(processNextPending);
            }
            return key;
        },

        /**
         * Retrieve a base64 image by its key (file path or hash key).
         */
        get: async function (path: string): Promise<string> {
            try {
                if (!path) return '';

                if (KEY_TO_BASE64.has(path)) {
                    return KEY_TO_BASE64.get(path)!;
                }

                // Memory mode lookup (strip query parameters)
                const basePath = path.split('?')[0];
                const normalized = normalizeKey(basePath);
                const base64str = MEMORY_IMAGES.get(basePath) ?? MEMORY_IMAGES.get(normalized) ?? '';
                if (base64str) {
                    return base64str;
                }

                const fs = ensureService();
                if (!fs) {
                    console.warn('[file] No project file service available');
                    return '';
                }

                // URL decode: IndexedDB stores raw characters, but Markdown
                // image srcs get URL-encoded by HTML parsers.
                const decodedPath = decodeURIComponent(path);
                const meta = await fs.stat(decodedPath);
                if (!meta) {
                    console.warn('[file] file not found', { path, decodedPath });
                    return '';
                }
                if (meta.isDirectory) {
                    console.log('[file] path is a directory, redirecting');
                    return '';
                }

                const buffer = await fs.readBinary(decodedPath);
                const ext = meta.name.split('.').pop()?.toLowerCase() ?? 'png';
                const mimeType = `image/${ext === 'jpg' ? 'jpeg' : ext}`;
                const base64Url = `data:${mimeType};base64,${bufferToBase64(buffer)}`;
                return base64Url;
            } catch (e) {
                console.error('[file] error reading file', { path, e });
                return "";
            }
        },

        clear() {
            MEMORY_IMAGES.clear();
            KEY_TO_BASE64.clear();
            KEY_TO_PATH.clear();
            HASH_TO_KEY.clear();
            PENDING.clear();
        },

        /**
         * Serialize the cache for session persistence.
         * - FS mode: { "/images/abc.png": "/images/abc.png" } (bytes)
         * - Memory mode: { key: base64 } (browser behaviour)
         */
        values(): Record<string, string> {
            const paths = Object.fromEntries(KEY_TO_PATH.entries());
            if (Object.keys(paths).length > 0) {
                return paths;
            }
            return Object.fromEntries(MEMORY_IMAGES.entries());
        },

        /**
         * Restore a persisted mapping. Accepts both formats:
         * - values starting with a data URI → memory mode entries
         * - otherwise → FS path entries (+ background prefetch)
         *
         * Fire-and-forget (no returned Promise) for compatibility with
         * existing callers that do not `await` it.
         */
        load(values: Record<string, string>) {
            const entries = Object.entries(values);
            const pathEntries: [string, string][] = [];

            entries.forEach(([key, value]) => {
                if (typeof value === 'string' && value.startsWith('data:')) {
                    // Memory mode (browser) session data; normalise the key
                    // without query params to match get()'s lookup
                    const key0 = key.split('?')[0];
                    MEMORY_IMAGES.set(key0, value);
                    MEMORY_IMAGES.set(normalizeKey(key0), value);
                    HASH_TO_KEY.set(makeHash(value), key);
                } else {
                    // FS mode (desktop / add-in) session data: value is a path
                    KEY_TO_PATH.set(key, value);
                    pathEntries.push([key, value]);
                    const hash = value.replace(`${IMAGE_DIR}/`, '').replace(/_(w_\d+_h_\d+)?\.png$/, '');
                    HASH_TO_KEY.set(hash, key);
                }
            });

            // Eagerly fetch FS-mode images in the background so rendering
            // does not wait on disk reads.
            if (pathEntries.length === 0) return;
            const svc = ensureService();
            if (!svc) return;

            Promise.allSettled(
                pathEntries.map(async ([, p]) => {
                    if (KEY_TO_BASE64.has(p)) return;
                    const base64 = await svc.readText(p, { encoding: 'base64' });
                    KEY_TO_BASE64.set(p, `data:image/png;base64,${base64}`);
                })
            ).then((results) => {
                for (const result of results) {
                    if (result.status === 'rejected') {
                        console.warn('[imageCache.load] failed to fetch image:', result.reason);
                    }
                }
            });
        },
    };
};

export default createImageCache();