/**
 * Desktop version of the image cache.
 *
 * Instead of storing base64 blobs in memory (and later in the database),
 * we write images to the project filesystem via the local file service,
 * and only persist the file path in session data.
 *
 * This dramatically reduces session JSON size (from MB to bytes).
 *
 * IMPORTANT: Unlike the browser version, `values()` serializes only file
 * paths (no base64). When restoring a session, `load()` eagerly fetches
 * all images from the server into memory so that `get()` remains
 * synchronous (matching the browser API contract).
 */

import { getProjectFileService } from 'chat-list/service/file';
import { bufferToBase64 } from './file';

// ── Re-exported utilities (same as browser version) ───────────────────

/** Simple string hasher (identical to browser image.ts). */
export const hashString = (str: string): string => {
    let hash = 5381;
    for (let i = 0, len = str.length; i < len; i++) {
        hash = ((hash << 5) + hash) + str.charCodeAt(i);
        hash |= 0;
    }
    return Math.abs(hash).toString(36);
};

/** Get image dimensions from a base64 data URI (identical to browser image.ts). */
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

const makeHash = (value: string): string => {
    const h1 = hashString(value);
    const h2 = hashString(value.split('').reverse().join(''));
    return `${value.length}_${h1}_${h2}`;
};

// ── In-memory caches ──────────────────────────────────────────────────
// KEY_TO_BASE64: file path → base64 data URI (used during rendering)
const KEY_TO_BASE64 = new Map<string, string>();
// KEY_TO_PATH: file path → file path (serialised into session JSON)
const KEY_TO_PATH = new Map<string, string>();
const HASH_TO_KEY = new Map<string, string>();

const IMAGE_DIR = 'images';

function ensureService() {
    try {
        return getProjectFileService();
    } catch {
        return null;
    }
}

async function fetchBase64FromServer(filePath: string): Promise<string> {
    const svc = ensureService();
    if (!svc) return '';
    try {
        const base64 = await svc.readText(filePath, { encoding: 'base64' });
        return `data:image/png;base64,${base64}`;
    } catch {
        return '';
    }
}

export const createImageCache = () => {
    return {
        /**
         * Store a base64 image to the project filesystem.
         * @param value - base64 data URI string
         * @param _url - ignored in desktop mode; kept for API compatibility
         * @returns the file path used as key (e.g. "/images/123_abc_def.png")
         */
        set: async function (value: string, _url?: string): Promise<string> {
            // Strip data URI prefix so hash is based on raw base64 only, ignoring MIME type
            let rawForHash = value;
            if (value.includes(';base64,')) {
                rawForHash = value.split(';base64,')[1] || value;
            } else if (value.startsWith('data:')) {
                rawForHash = value.split(',')[1] || value;
            }
            const hash = makeHash(rawForHash);
            if (HASH_TO_KEY.has(hash)) {
                return HASH_TO_KEY.get(hash)!;
            }

            const { width, height } = await getImgSize(value);

            const filePath = `${IMAGE_DIR}/${hash}_w_${width}_h_${height}.png`;

            const svc = ensureService();
            if (svc) {
                // Extract raw base64 from any data URI (image/*, application/octet-stream, etc.)
                let base64Data = value;
                if (value.includes(';base64,')) {
                    base64Data = value.split(';base64,')[1] || '';
                } else if (value.startsWith('data:')) {
                    base64Data = value.split(',')[1] || value;
                }
                if (!base64Data) {
                    base64Data = value;
                }
                const binaryStr = atob(base64Data);
                const bytes = new Uint8Array(binaryStr.length);
                for (let i = 0; i < binaryStr.length; i++) {
                    bytes[i] = binaryStr.charCodeAt(i);
                }
                try {
                    await svc.mkdir(IMAGE_DIR);
                } catch {
                    // Directory may already exist
                }
                await svc.writeBinary(filePath, bytes);
            }

            KEY_TO_BASE64.set(filePath, value);
            KEY_TO_PATH.set(filePath, filePath);
            HASH_TO_KEY.set(hash, filePath);
            return filePath;
        },

        /**
         * Retrieve a base64 image by its file path.
         * Synchronous — returns data from the in-memory cache.
         * Populated during `load()` or `set()`.
         */
        get: async function (path: string): Promise<string> {
            try {
               
                if (!path) return '';
                if (KEY_TO_BASE64.has(path)) {
                    return KEY_TO_BASE64.get(path)!;
                }
                // Path is known but base64 not yet loaded (shouldn't happen
                // after load() completes, but return empty string gracefully)
               
                const fs = ensureService();
               
                if (!fs) {
                    console.warn('[file] No project file service available');
                    // return 'No project selected. Please select a project first.';
                    return '';
                }
               
                const meta = await fs.stat(path);
                if (!meta) {
                    console.warn('[file] file not found', { path });
                    // return `File not found: ${path}`;
                    return '';
                }
               
                console.log('[file] read meta', { name: meta.name, size: meta.size, mimeType: meta.mimeType, isDirectory: meta.isDirectory });

                if (meta.isDirectory) {
                    console.log('[file] path is a directory, redirecting');
                    // return `"${path}" is a directory. Use **file --map ${path}** to list contents.`;
                    return '';
                }
                console.log('[file] image file detected', { path });
                const buffer = await fs.readBinary(path);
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
            KEY_TO_BASE64.clear();
            KEY_TO_PATH.clear();
            HASH_TO_KEY.clear();
        },

        /**
         * @returns a record mapping file path to file path (no base64 data).
         * Example: { "/images/abc.png": "/images/abc.png" }
         */
        values(): Record<string, string> {
            return Object.fromEntries(KEY_TO_PATH.entries());
        },

        /**
         * Load a previously persisted image path mapping into memory,
         * then eagerly fetch all images from the server in the background.
         *
         * This is fire-and-forget (no returned Promise) to stay compatible
         * with the browser version, where `load()` is synchronous. Callers
         * across both environments call it without `await`.
         */
        load(values: Record<string, string>) {
            const entries = Object.entries(values);

            // Build path mapping first
            entries.forEach(([key, path]) => {
                KEY_TO_PATH.set(key, path);
                const hash = path.replace(`${IMAGE_DIR}/`, '').replace(/_(w_\d+_h_\d+)?\.png$/, '');
                HASH_TO_KEY.set(hash, key);
            });

            // Eagerly fetch all images in background
            const svc = ensureService();
            if (!svc) return;

            Promise.allSettled(
                entries.map(async ([, path]) => {
                    const base64 = await svc.readText(path, { encoding: 'base64' });
                    KEY_TO_BASE64.set(path, `data:image/png;base64,${base64}`);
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
