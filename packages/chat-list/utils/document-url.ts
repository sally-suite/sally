/**
 * Deep links for document edit workspace (hash router under /chat).
 * filePath is project-relative; may contain slashes — encoded as a single path segment.
 */
export function encodeFileRef(filePath: string): string {
  const normalized = filePath.replace(/^\/+/, '');
  return encodeURIComponent(normalized);
}

export function decodeFileRef(fileRef: string): string {
  try {
    return decodeURIComponent(fileRef);
  } catch {
    return fileRef;
  }
}

/** Origin + pathname of the chat SPA (e.g. https://host/chat). */
export function getChatSpaBase(): string {
  const { origin, pathname } = window.location;
  if (pathname.includes('/chat')) {
    const idx = pathname.indexOf('/chat');
    return `${origin}${pathname.slice(0, idx + '/chat'.length)}`;
  }
  return `${origin}/chat`;
}

export function buildDocumentEditUrl(projectId: number, filePath: string): string {
  const ref = encodeFileRef(filePath);
  return `${getChatSpaBase()}#/p/${projectId}/edit/${ref}`;
}

export function parseDocumentEditHash(hash: string): { projectId: number; filePath: string } | null {
  const path = hash.replace(/^#?\/?/, '');
  const m = path.match(/^p\/(\d+)\/edit\/(.+)$/);
  if (!m) return null;
  const projectId = Number(m[1]);
  if (!Number.isFinite(projectId)) return null;
  const filePath = decodeFileRef(m[2]);
  if (!filePath) return null;
  return { projectId, filePath };
}
