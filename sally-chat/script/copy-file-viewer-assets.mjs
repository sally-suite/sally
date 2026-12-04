import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import chalk from 'chalk';
import { FILE_VIEWER_PUBLIC_URL, fileViewerPublishDir } from './file-viewer-constants.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SALLY_ROOT = path.resolve(__dirname, '..');

/** Staging dir (underscore = excluded from `listStaticProjects`). Dev maps to `FILE_VIEWER_PUBLIC_URL`. */
export const FILE_VIEWER_STAGING = path.join(SALLY_ROOT, 'static', '_file-viewer');

export function ensureFileViewerStaging() {
  fs.mkdirSync(FILE_VIEWER_STAGING, { recursive: true });
  execSync(
    `npx --no-install file-viewer-copy-assets "${FILE_VIEWER_STAGING}" --no-clean`,
    { cwd: SALLY_ROOT, stdio: 'inherit' },
  );
}

/** Copy staged assets to `{publicRoot}/lib/file-viewer` for desk / enter production. */
export function publishFileViewerAssets(publicRoot) {
  ensureFileViewerStaging();
  const dest = fileViewerPublishDir(publicRoot);
  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(FILE_VIEWER_STAGING, dest, { recursive: true });
  console.log(chalk.green(`[file-viewer] published → ${dest} (${FILE_VIEWER_PUBLIC_URL})`));
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  ensureFileViewerStaging();
}