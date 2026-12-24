import { getProjectFileService } from 'chat-list/service/file';
import { fetchDesktopFileBlob, getDesktopPreviewProject } from 'chat-list/service/relay-scope';

const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico'];

export function isImageFile(filename: string): boolean {
    const ext = filename.split('.').pop()?.toLowerCase() || '';
    return IMAGE_EXTENSIONS.includes(ext);
}

// Note: do NOT rely on blob.type here — some file service implementations
// (e.g. local.ts readBlob) return blobs without a MIME type, so we derive
// the type from the file extension instead.
const EXT_TO_MIME: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    bmp: 'image/bmp',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    ico: 'image/x-icon',
};

// Cache of path -> object URL so repeated hovers don't re-read the blob.
const previewUrlCache = new Map<string, string>();
// In-flight requests keyed by path, to dedupe concurrent hovers.
const pendingRequests = new Map<string, Promise<string | null>>();
const MAX_CACHE_SIZE = 50;

function evictOldest() {
    const oldestKey = previewUrlCache.keys().next().value;
    if (oldestKey !== undefined) {
        const url = previewUrlCache.get(oldestKey);
        previewUrlCache.delete(oldestKey);
        if (url) {
            URL.revokeObjectURL(url);
        }
    }
}

/**
 * Lazily loads an image file as an object URL for preview purposes.
 * Returns null if the file cannot be read or is not an image.
 */
export function getImagePreviewUrl(path: string): Promise<string | null> {
    const desktop = getDesktopPreviewProject();
    const cacheKey = desktop ? `desktop:${desktop.deviceId}:${desktop.id}:${path}` : path;
    const cached = previewUrlCache.get(cacheKey);
    if (cached) {
        return Promise.resolve(cached);
    }

    const pending = pendingRequests.get(cacheKey);
    if (pending) {
        return pending;
    }

    const request = (async () => {
        try {
            const service = getProjectFileService();
            // URL-backed stores: hand the http URL straight to <img> (progressive
            // render + browser cache); no blob read, no base64. Cached like blob
            // URLs so repeated hovers don't re-request (desktop transit stash).
            if (service?.getContentUrl) {
                const url = await service.getContentUrl(path);
                if (url) {
                    if (previewUrlCache.size >= MAX_CACHE_SIZE) {
                        evictOldest();
                    }
                    previewUrlCache.set(cacheKey, url);
                    return url;
                }
            }
            let blob: Blob | null = null;
            if (desktop) {
                blob = (await fetchDesktopFileBlob(desktop, path)).blob;
            } else {
                if (!service) return null;
                blob = await service.readBlob(path);
            }
            if (!blob || blob.size === 0) return null;
            const ext = path.split('.').pop()?.toLowerCase() || '';
            const mime = EXT_TO_MIME[ext];
            if (!mime) return null;
            // Re-wrap with the correct MIME type when the blob has none or
            // a generic one, otherwise the browser may refuse to render it.
            let url: string;
            if (blob.type && blob.type !== 'application/octet-stream') {
                url = URL.createObjectURL(blob);
            } else {
                url = URL.createObjectURL(new Blob([blob], { type: mime }));
            }
            if (previewUrlCache.size >= MAX_CACHE_SIZE) {
                evictOldest();
            }
            previewUrlCache.set(cacheKey, url);
            return url;
        } catch (error) {
            console.warn('Failed to load image preview for', path, error);
            return null;
        } finally {
            pendingRequests.delete(cacheKey);
        }
    })();

    pendingRequests.set(cacheKey, request);
    return request;
}
