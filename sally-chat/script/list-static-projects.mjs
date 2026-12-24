import fs from 'fs';
import path from 'path';

/** Names that must not be built as webpack static apps (asset drops, etc.). */
const NON_PROJECT_DIRS = new Set(['file-viewer']);

/**
 * List webpack entry projects under `static/` (one folder = one `--name` build).
 * Skips `_share`, `_file-viewer`, dot dirs, and known non-app folders.
 */
export function listStaticProjects(staticRoot) {
  return fs
    .readdirSync(staticRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter(
      (name) =>
        !name.startsWith('_') &&
        !name.startsWith('.') &&
        !NON_PROJECT_DIRS.has(name),
    );
}