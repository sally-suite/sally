import path from 'path';

/** URL path (no trailing slash) — must match `packages/chat-list/.../file-viewer-assets.ts`. */
export const FILE_VIEWER_PUBLIC_URL_PATH = '/lib/file-viewer';

export const FILE_VIEWER_PUBLIC_URL = `${FILE_VIEWER_PUBLIC_URL_PATH}/`;

export function fileViewerPublishDir(publicRoot) {
  return path.join(publicRoot, 'lib', 'file-viewer');
}