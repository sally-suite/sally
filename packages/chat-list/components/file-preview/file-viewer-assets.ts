import { setDefaultFullAssetBaseUrl } from '@file-viewer/react-full';

/** Keep in sync with `sally-chat/script/file-viewer-constants.mjs`. */
export const FILE_VIEWER_PUBLIC_URL = '/lib/file-viewer/';

let configured = false;

/** Point WASM/worker assets at `<origin>/lib/file-viewer/` (published by sally-chat build). */
export function ensureFileViewerAssetsBase(): void {
    if (configured || typeof window === 'undefined') return;
    setDefaultFullAssetBaseUrl(`${window.location.origin}${FILE_VIEWER_PUBLIC_URL}`);
    configured = true;
}
