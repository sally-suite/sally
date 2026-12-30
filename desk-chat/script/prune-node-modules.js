#!/usr/bin/env node
/**
 * Prune node_modules after esbuild bundling.
 * 
 * Since esbuild bundles all pure-JS dependencies into bundle.js,
 * we only need to keep:
 *   1. Native modules (sqlite3, @sequelize/sqlite3) with their full dependency tree
 *   2. pg and its dependencies (even though most is bundled, pg may need native bits)
 *   3. module-alias (used by the bundle to resolve paths at runtime)
 * 
 * Usage: node script/prune-node-modules.js
 */

const fs = require('fs');
const path = require('path');

const serverDir = path.join(__dirname, '../server');
const nodeModulesDir = path.join(serverDir, 'node_modules');

// Target platform of the package being built. Defaults to the build host;
// can be overridden with an argument or TARGET_PLATFORM env var when
// cross-building. Only this platform's native binaries are kept.
const targetPlatform = process.argv[2] || process.env.TARGET_PLATFORM || process.platform;

// These modules are marked as "external" in esbuild config,
// so they are NOT in the bundle. They need their full dependency
// tree to remain in node_modules.
const BASE_EXTERNAL_MODULES = [
  'sqlite3',
  '@sequelize/sqlite3',
  'pg',
  'module-alias',
  // Native canvas JS wrapper (used by pdf-to-image tool).
  '@napi-rs/canvas',
  // ESM-only, imported at runtime through a Function wrapper (invisible to
  // esbuild): used by file_read PDF extraction and pdf_add_comments quote
  // locating. Must stay in node_modules after bundling.
  'pdfjs-dist',
];

// Platform-specific canvas binaries (each is ~30MB). A universal macOS build
// needs both Darwin slices; every other target only needs its own.
const CANVAS_PLATFORM_MODULES = {
  darwin: ['@napi-rs/canvas-darwin-arm64', '@napi-rs/canvas-darwin-x64'],
  win32: ['@napi-rs/canvas-win32-x64-msvc'],
  linux: ['@napi-rs/canvas-linux-x64-gnu'],
};

// Windows-only ACL sandbox runtime (shell-sandbox code is bundled, but the DSH
// ACL runner library is resolved at runtime via require.resolve from the
// bundle and spawns as a subprocess; koffi carries its .node binary).
// shell-sandbox only resolves this chain when process.platform === 'win32'.
const WINDOWS_ONLY_MODULES = [
  '@deepseek-ai/dsh-sandbox-windows-acl',
  '@deepseek-ai/dsh-subprocess',
  '@deepseek-ai/dsh-error',
  '@deepseek-ai/dsh-skill',
  '@deepseek-ai/dsh-scope',
  '@deepseek-ai/dsh-llm',
  '@deepseek-ai/dsh-win32-process',
  '@deepseek-ai/dsh-lazy-require',
  '@deepseek-ai/dsh-util-values',
  '@deepseek-ai/schemastery',
  '@deepseek-ai/cosmokit',
  '@deepseek-ai/cordis',
  'koffi',
  'yaml',
  // koffi's native binary ships via this optional platform package (npm may
  // not install it under the server tree through the file: dep chain).
  '@koromix/koffi-win32-x64',
];

const EXTERNAL_MODULES = [
  ...BASE_EXTERNAL_MODULES,
  ...(CANVAS_PLATFORM_MODULES[targetPlatform] || []),
  ...(targetPlatform === 'win32' ? WINDOWS_ONLY_MODULES : []),
];

let stats = { deleted: 0, kept: 0, savedBytes: 0 };

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function getSize(itemPath) {
  try {
    const stat = fs.statSync(itemPath);
    if (stat.isDirectory()) {
      let total = 0;
      for (const item of fs.readdirSync(itemPath)) {
        total += getSize(path.join(itemPath, item));
      }
      return total;
    }
    return stat.size;
  } catch { return 0; }
}

/**
 * Collect the full transitive dependency closure of the given packages.
 * This scans each module's package.json recursively to find all dependencies.
 */
function collectDependencyClosure(rootNames) {
  const closure = new Set(rootNames);
  const queue = [...rootNames];

  while (queue.length > 0) {
    const name = queue.shift();
    if (name.startsWith('@')) {
      // For scoped packages, the name might be @scope/name in node_modules
      // or @scope/name inside the @scope directory
      const pkgPath = path.join(nodeModulesDir, name, 'package.json');
      if (!fs.existsSync(pkgPath)) {
        // Try @scope/name under node_modules/@scope
        const [scope, pkg] = name.split('/');
        const altPath = path.join(nodeModulesDir, scope, pkg, 'package.json');
        if (fs.existsSync(altPath)) {
          try {
            const pkgJson = JSON.parse(fs.readFileSync(altPath, 'utf-8'));
            const deps = { ...pkgJson.dependencies, ...pkgJson.peerDependencies };
            if (deps) {
              for (const dep of Object.keys(deps)) {
                if (!closure.has(dep)) {
                  closure.add(dep);
                  queue.push(dep);
                }
              }
            }
          } catch {}
        }
        continue;
      }
    }

    // Regular package or @scope/name package
    // Try direct path first, then nested under @scope
    const pkgPath = path.join(nodeModulesDir, name, 'package.json');
    if (fs.existsSync(pkgPath)) {
      try {
        const pkgJson = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
        const deps = { ...pkgJson.dependencies };
        if (deps) {
          for (const dep of Object.keys(deps)) {
            if (!closure.has(dep)) {
              closure.add(dep);
              queue.push(dep);
            }
          }
        }
      } catch {}
    }
  }

  return closure;
}

/**
 * Prune the node_modules directory, keeping only packages in keepSet.
 */
function pruneNodeModules(dir, keepSet) {
  if (!fs.existsSync(dir)) return;

  const items = fs.readdirSync(dir);

  for (const item of items) {
    const itemPath = path.join(dir, item);
    if (item === '.package-lock.json' || item === '.cache' || item === '.package-lock') continue;

    try {
      const itemLstat = fs.lstatSync(itemPath);
      // Broken file: deps leave dead symlinks; statSync fails and we used to skip them,
      // which breaks electron-builder universal merge (ENOENT on extraResources).
      if (itemLstat.isSymbolicLink()) {
        if (keepSet.has(item)) {
          stats.kept++;
        } else {
          fs.rmSync(itemPath, { force: true });
          stats.deleted++;
          console.log(`  🗑️ Removed symlink: ${item}`);
        }
        continue;
      }
      if (!itemLstat.isDirectory()) continue;

      // Handle scoped packages (@scope)
      if (item.startsWith('@')) {
        // Check each sub-package within the @scope dir
        const subItems = fs.readdirSync(itemPath);
        let keptCount = 0;
        for (const sub of subItems) {
          const subPath = path.join(itemPath, sub);
          const subLstat = fs.lstatSync(subPath);
          if (subLstat.isSymbolicLink()) {
            const scopedName = `${item}/${sub}`;
            if (keepSet.has(scopedName) || keepSet.has(item)) {
              stats.kept++;
              keptCount++;
            } else {
              fs.rmSync(subPath, { force: true });
              stats.deleted++;
              console.log(`  🗑️ Removed symlink: ${scopedName}`);
            }
            continue;
          }
          if (!subLstat.isDirectory()) {
            // Keep non-directory files (like .DS_Store is harmless, but remove it)
            if (sub !== '.DS_Store') keptCount++;
            continue;
          }
          const scopedName = `${item}/${sub}`;
          if (keepSet.has(scopedName) || keepSet.has(item)) {
            stats.kept++;
            keptCount++;
          } else {
            const size = getSize(subPath);
            fs.rmSync(subPath, { recursive: true, force: true });
            stats.deleted++;
            stats.savedBytes += size;
            console.log(`  🗑️ Removed: ${scopedName} (${formatBytes(size)})`);
          }
        }
        // Remove empty scope directory
        const remaining = fs.readdirSync(itemPath);
        if (remaining.length === 0 || (remaining.length === 1 && remaining[0] === '.package-lock.json')) {
          fs.rmSync(itemPath, { recursive: true, force: true });
        }
        continue;
      }

      // Regular packages (non-scoped)
      if (keepSet.has(item)) {
        stats.kept++;
      } else {
        const size = getSize(itemPath);
        fs.rmSync(itemPath, { recursive: true, force: true });
        stats.deleted++;
        stats.savedBytes += size;
        console.log(`  🗑️ Removed: ${item} (${formatBytes(size)})`);
      }
    } catch (err) {
      // lstat itself failing (ENOENT) is the signature of npm reify's broken
      // junctions (e.g. ".shell-sandbox-fuCDKFmE" left behind by file: deps
      // + --force): fs cannot lstat them, electron-builder's walk crashes on
      // them, and the dead-symlink scan below cannot see them either. Force
      // remove — an unreadable node_modules entry is worthless.
      fs.rmSync(itemPath, { recursive: true, force: true });
      stats.deleted++;
      console.log(`  🗑️ Removed unreadable entry: ${item}`);
    }
  }
}

// ── Main ────────────────────────────────────
console.log('\n🔍 Building dependency tree for external modules...');
console.log(`🖥️ Target platform: ${targetPlatform}`);
console.log(`📁 Target: ${nodeModulesDir}\n`);

if (!fs.existsSync(nodeModulesDir)) {
  console.error('❌ node_modules not found at:', nodeModulesDir);
  process.exit(1);
}

const originalSize = getSize(nodeModulesDir);
console.log(`📊 Original size: ${formatBytes(originalSize)}`);

// Collect all packages to keep
console.log('\n📋 External modules (need full dependency tree):');
for (const mod of EXTERNAL_MODULES) {
  const modPath = path.join(nodeModulesDir, ...mod.split('/'));
  if (fs.existsSync(modPath)) {
    console.log(`   - ${mod}`);
  } else {
    console.log(`   - ${mod} (not installed)`);
  }
}

const keepSet = collectDependencyClosure(EXTERNAL_MODULES);
console.log(`\n🔢 Packages to keep (including transitive deps): ${keepSet.size}`);

console.log('\n🔍 Pruning node_modules...\n');
pruneNodeModules(nodeModulesDir, keepSet);

// Packages imported at runtime through a Function-wrapped dynamic import
// (`new Function('s','return import(s)')`) are invisible to esbuild and must
// exist in server/node_modules in the packaged app. npm may hoist them out of
// server/node_modules into a parent workspace node_modules, so copy them in
// explicitly (skipping sourcemaps and type files to keep the app lean).
const RUNTIME_DYNAMIC_MODULES = ['pdfjs-dist'];
for (const mod of RUNTIME_DYNAMIC_MODULES) {
  const dest = path.join(nodeModulesDir, ...mod.split('/'));
  if (fs.existsSync(dest)) {
    console.log(`  ✅ ${mod} already present in server/node_modules`);
    continue;
  }
  let src;
  try {
    src = path.dirname(require.resolve(path.join(mod, 'package.json'), { paths: [serverDir] }));
  } catch {
    console.warn(`  ⚠️ ${mod} not found via require.resolve - it will be MISSING at runtime`);
    continue;
  }
  fs.cpSync(src, dest, {
    recursive: true,
    filter: (srcPath) => {
      const base = path.basename(srcPath);
      if (base.endsWith('.map') || base.endsWith('.d.ts')) return false;
      if (base === 'types' && fs.statSync(srcPath).isDirectory()) return false;
      return true;
    },
  });
  console.log(`  📦 Copied ${mod} (${formatBytes(getSize(dest))}) from ${path.relative(serverDir, src)}`);
}

// Dead symlinks anywhere under node_modules (e.g. nested .bin) break universal mac builds.
let deadSymlinks = 0;
function removeDeadSymlinks(dir) {
  if (!fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    let lstat;
    try {
      lstat = fs.lstatSync(full);
    } catch {
      // Unreadable entry (broken junction): remove best-effort so the
      // packager never walks into it.
      try { fs.rmSync(full, { recursive: true, force: true }); deadSymlinks++; } catch {}
      continue;
    }
    if (lstat.isSymbolicLink()) {
      if (!fs.existsSync(full)) {
        fs.rmSync(full, { force: true });
        deadSymlinks++;
        console.log(`  🗑️ Removed dead symlink: ${path.relative(nodeModulesDir, full)}`);
      }
      continue;
    }
    if (lstat.isDirectory()) removeDeadSymlinks(full);
  }
}
console.log('\n🧹 Scanning for dead symlinks...');
removeDeadSymlinks(nodeModulesDir);
if (deadSymlinks > 0) {
  console.log(`   Removed ${deadSymlinks} dead symlink(s).`);
}

console.log(`\n✅ Pruning complete!`);
console.log(`   Kept: ${stats.kept} packages`);
console.log(`   Removed: ${stats.deleted} packages`);
console.log(`   Space saved: ${formatBytes(stats.savedBytes)}`);
console.log(`   Original size: ${formatBytes(originalSize)}`);
console.log(`   Estimated new size: ${formatBytes(Math.max(0, originalSize - stats.savedBytes))}`);