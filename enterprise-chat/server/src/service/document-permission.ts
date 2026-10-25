/**
 * In-memory permission revision for document share (bump on revoke / disable link).
 * Clients compare permissionEpoch from resolve with last seen; SSE also pushes updates.
 */

type DocKey = string;

const epochByDoc = new Map<DocKey, number>();

function docKey(projectId: number, filePath: string): DocKey {
  return `${projectId}:${filePath.trim()}`;
}

export function getDocumentPermissionEpoch(projectId: number, filePath: string): number {
  return epochByDoc.get(docKey(projectId, filePath)) || 0;
}

export function bumpDocumentPermissionEpoch(projectId: number, filePath: string): number {
  const key = docKey(projectId, filePath);
  const next = (epochByDoc.get(key) || 0) + 1;
  epochByDoc.set(key, next);
  return next;
}
