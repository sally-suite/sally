// electron/init-user-dir.js
const path = require('path');
const fs = require('fs');
const os = require('os');

const SALLY_DIR_NAME = '.Sally';
const SEED_DIR_NAME = 'seed';
const VERSION_FILE = '.version';

/**
 * Get the ~/.Sally directory path.
 */
function getUserDir() {
  return path.join(os.homedir(), SALLY_DIR_NAME);
}

/**
 * Get the seed directory path (where pre-bundled templates live).
 */
function getSeedDir(app) {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, SEED_DIR_NAME);
  }
  return path.join(__dirname, '..', SEED_DIR_NAME);
}

/**
 * Recursively copy a directory from src to dest.
 * If `overwrite` is false, existing files are NOT overwritten.
 */
function copyRecursiveSync(src, dest, overwrite = false) {
  fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    // Skip hidden files (including .DS_Store, .gitkeep)
    if (entry.name.startsWith('.')) continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyRecursiveSync(srcPath, destPath, overwrite);
    } else if (overwrite || !fs.existsSync(destPath)) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

/**
 * Ensure ~/.Sally exists, merging seed templates on first launch.
 *
 * - First install:      Full copy from seed/ → ~/.Sally
 * - Reinstall/update:   Copy new files from seed/ that don't exist yet
 * - Normal relaunch:    Skip copy, just ensure core dirs exist
 *
 * @param {Electron.App} app  - The Electron app instance
 * @returns {string} The path to the user directory
 */
async function ensureUserDir(app) {
  const userDir = getUserDir();
  const seedDir = getSeedDir(app);

  if (!fs.existsSync(seedDir)) {
    // No seed directory — just create empty structure
    console.warn(`[Init] Seed directory not found: ${seedDir}, creating empty ~/.Sally`);
    fs.mkdirSync(userDir, { recursive: true });
    ensureCoreSubdirs(userDir);
    return userDir;
  }

  if (!fs.existsSync(userDir)) {
    // First install: full copy
    console.log(`[Init] First launch detected. Creating ~/.Sally from seed: ${seedDir}`);
    fs.mkdirSync(userDir, { recursive: true });
    copyRecursiveSync(seedDir, userDir, true);
    ensureCoreSubdirs(userDir);
    console.log(`[Init] ✅ User directory initialized at: ${userDir}`);
    return userDir;
  }

  // ~/.Sally already exists — merge new seed files without overwriting
  console.log(`[Init] ~/.Sally exists. Merging new seed files...`);
  copyRecursiveSync(seedDir, userDir, false);
  ensureCoreSubdirs(userDir);
  console.log(`[Init] ✅ Merge complete. (existing files preserved)`);

  return userDir;
}

/**
 * Ensure core subdirectories exist inside ~/.Sally.
 */
function ensureCoreSubdirs(userDir) {
  const dirs = [
    path.join(userDir, 'skills'),
    path.join(userDir, 'memories'),
    path.join(userDir, 'config'),
    path.join(userDir, 'data'),
  ];
  for (const dir of dirs) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

module.exports = { ensureUserDir, getUserDir };