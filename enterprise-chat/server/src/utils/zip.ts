import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';

/**
 * Extract a zip archive to a destination directory (pure Node.js, no external unzip needed).
 *
 * - Skips `__MACOSX/` metadata and directory entries.
 * - Guards against zip-slip path traversal (entries with `..` or absolute paths).
 * - Flattens: if the zip content is entirely inside a single top-level dir,
 *   moves its contents up one level so files end up at destDir/ directly.
 * - Removes `__MACOSX` metadata dir if present.
 */
export async function extractZip(
  zipPath: string,
  destDir: string,
  onProgress?: (msg: string) => void,
): Promise<void> {
  fs.mkdirSync(destDir, { recursive: true });
  const resolvedDest = path.resolve(destDir);

  const zipData = fs.readFileSync(zipPath);
  const zip = await JSZip.loadAsync(new Uint8Array(zipData));
  const files = Object.keys(zip.files).filter(
    (name) => !name.startsWith('__MACOSX/') && !name.endsWith('/'),
  );

  onProgress?.(`Extracting ${files.length} files...`);

  for (const filePath of files) {
    // Zip-slip protection: entry paths must resolve inside destDir
    const fullPath = path.resolve(destDir, filePath);
    if (!fullPath.startsWith(resolvedDest + path.sep) && fullPath !== resolvedDest) {
      throw new Error(`Unsafe zip entry path detected: ${filePath}`);
    }
    const entry = zip.files[filePath];
    if (!entry) continue;
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    const content = await entry.async('nodebuffer');
    fs.writeFileSync(fullPath, new Uint8Array(content));
  }

  // Flatten: if the zip content is entirely inside a single top-level dir,
  // move its contents up one level so the skill ends up at destDir/ directly.
  const entries = fs.readdirSync(destDir).filter((n) => n !== '__MACOSX');
  if (entries.length === 1) {
    const single = path.join(destDir, entries[0]);
    if (fs.statSync(single).isDirectory()) {
      const tmpDir = path.join(destDir, '.__tmp_flatten');
      fs.renameSync(single, tmpDir);
      const inner = fs.readdirSync(tmpDir);
      for (const name of inner) {
        fs.renameSync(path.join(tmpDir, name), path.join(destDir, name));
      }
      fs.rmdirSync(tmpDir);
    }
  }

  // Remove macOS metadata dirs
  const macosDir = path.join(destDir, '__MACOSX');
  if (fs.existsSync(macosDir)) {
    fs.rmSync(macosDir, { recursive: true, force: true });
  }
}
