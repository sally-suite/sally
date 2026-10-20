import fs from 'fs';
import path from 'path';

export interface RealpathSync {
  (p: string): string;
}

/**
 * Case-insensitive subpath check (realpath-normalized on macOS/Windows).
 * Shared by enterprise file routes and strict project path resolution.
 */
export function isSubPath(
  parent: string,
  child: string,
  realpathSync: RealpathSync = fs.realpathSync,
): boolean {
  const normalizedParent = path.resolve(parent);
  const normalizedChild = path.resolve(child);

  if (process.platform === 'darwin' || process.platform === 'win32') {
    let realParent: string;
    try {
      realParent = realpathSync(normalizedParent);
    } catch {
      realParent = normalizedParent;
    }
    const inside = (p: string) =>
      p.toLowerCase().startsWith(realParent.toLowerCase() + path.sep) ||
      p.toLowerCase() === realParent.toLowerCase();

    if (inside(normalizedChild)) return true;
    try {
      return inside(realpathSync(normalizedChild));
    } catch {
      return false;
    }
  }

  if (
    normalizedChild.startsWith(normalizedParent + path.sep) ||
    normalizedChild === normalizedParent
  ) {
    return true;
  }
  return false;
}
