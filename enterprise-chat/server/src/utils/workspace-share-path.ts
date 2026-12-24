import path from 'path';

/** Paths reachable when viewing a shared HTML file (same dir + subdirs). */
export function isWorkspacePathAllowedForShare(
  anchorFilePath: string,
  requestedPath: string,
): boolean {
  const anchor = anchorFilePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const requested = requestedPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!anchor || !requested || requested.includes('..')) {
    return false;
  }
  if (requested === anchor) {
    return true;
  }
  const shareDir = path.posix.dirname(anchor);
  const rel = path.posix.relative(shareDir, requested);
  if (!rel || rel.startsWith('..') || path.posix.isAbsolute(rel)) {
    return false;
  }
  return true;
}
