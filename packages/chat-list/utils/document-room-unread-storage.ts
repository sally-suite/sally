const STORAGE_PREFIX = 'doc-room-unread:';

export type DocumentRoomUnreadSnapshot = {
  readIds: string[];
};

export function documentRoomUnreadStorageKey(
  projectId: number,
  filePath: string,
  userEmail: string,
): string {
  return `${STORAGE_PREFIX}${projectId}:${filePath}:${userEmail.trim().toLowerCase()}`;
}

export function loadDocumentRoomReadIds(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as DocumentRoomUnreadSnapshot | string[];
    if (Array.isArray(parsed)) return parsed.filter(Boolean);
    return Array.isArray(parsed.readIds) ? parsed.readIds : [];
  } catch {
    return [];
  }
}

export function saveDocumentRoomReadIds(key: string, readIds: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify({ readIds } satisfies DocumentRoomUnreadSnapshot));
  } catch {
    // ignore quota
  }
}
