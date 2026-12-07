#!/usr/bin/env node
/**
 * Prune node_modules after esbuild bundling.
 *
 * The enterprise server is bundled by esbuild into dist/bundle.js, which
 * inlines ALL pure-JS dependencies. After that, only the modules marked as
 * "external" in build-bundle.mjs need to remain in node_modules at runtime:
 *
 *   - pg       (PostgreSQL driver, required by sequelize via require("pg"))
 *   - pg-hstore (optional JSONB serialization helper used by sequelize)
 *   - pdfjs-dist (pure ESM, loaded via runtime dynamic import() in pandoc.ts)
 *
 * Everything else (pdf-parse, openai, jszip, zod, ...) is already inside the
 * bundle and is removed to shrink the Docker image.
 *
 * Usage: node prune-node-modules.mjs
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const nodeModulesDir = path.join(__dirname, 'node_modules');

// Modules marked as "external" in build-bundle.mjs are NOT in the bundle,
// so they need their full transitive dependency tree in node_modules.
//
// pg / pg-hstore are native modules required by sequelize at runtime.
// pdfjs-dist is loaded via a Function-wrapped dynamic import() in
// pandoc.ts (it is a pure ESM package that cannot be bundled into the
// CommonJS dist/bundle.js), so it must also remain on disk.
// @napi-rs/canvas is a native prebuilt module (pdf_to_image tool), external
// in build-bundle.mjs; its platform binaries live in optionalDependencies.
const EXTERNAL_MODULES = [
  'pg',
  'pg-hstore',
  'pdfjs-dist',
  '@napi-rs/canvas',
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
      const pkgPath = path.join(nodeModulesDir, name, 'package.json');
      if (!fs.existsSync(pkgPath)) {
        const [scope, pkg] = name.split('/');
        const altPath = path.join(nodeModulesDir, scope, pkg, 'package.json');
        if (fs.existsSync(altPath)) {
          try {
            const pkgJson = JSON.parse(fs.readFileSync(altPath, 'utf-8'));
            const deps = { ...pkgJson.dependencies, ...pkgJson.optionalDependencies, ...pkgJson.peerDependencies };
            for (const dep of Object.keys(deps)) {
              if (!closure.has(dep)) {
                closure.add(dep);
                queue.push(dep);
              }
            }
          } catch {}
        }
        continue;
      }
    }

    const pkgPath = path.join(nodeModulesDir, name, 'package.json');
    if (fs.existsSync(pkgPath)) {
      try {
        const pkgJson = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
        const deps = { ...pkgJson.dependencies, ...pkgJson.optionalDependencies };
        for (const dep of Object.keys(deps)) {
          if (!closure.has(dep)) {
            closure.add(dep);
            queue.push(dep);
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

  for (const item of fs.readdirSync(dir)) {
    const itemPath = path.join(dir, item);
    if (item === '.package-lock.json' || item === '.cache' || item === '.package-lock') continue;

    try {
      if (!fs.statSync(itemPath).isDirectory()) continue;

      if (item.startsWith('@')) {
        const subItems = fs.readdirSync(itemPath);
        let keptCount = 0;
        for (const sub of subItems) {
          const subPath = path.join(itemPath, sub);
          if (!fs.statSync(subPath).isDirectory()) {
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
        const remaining = fs.readdirSync(itemPath);
        if (remaining.length === 0 || (remaining.length === 1 && remaining[0] === '.package-lock.json')) {
          fs.rmSync(itemPath, { recursive: true, force: true });
        }
        continue;
      }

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
      // Skip permission errors etc.
    }
  }
}

// ── Main ────────────────────────────────────
console.log('\n🔍 Building dependency tree for external modules...');
console.log(`📁 Target: ${nodeModulesDir}\n`);

if (!fs.existsSync(nodeModulesDir)) {
  console.error('❌ node_modules not found at:', nodeModulesDir);
  process.exit(1);
}

const originalSize = getSize(nodeModulesDir);
console.log(`📊 Original size: ${formatBytes(originalSize)}`);

console.log('\n📋 External modules (need full dependency tree):');
for (const mod of EXTERNAL_MODULES) {
  const modPath = path.join(nodeModulesDir, ...mod.split('/'));
  console.log(fs.existsSync(modPath) ? `   - ${mod}` : `   - ${mod} (not installed)`);
}

const keepSet = collectDependencyClosure(EXTERNAL_MODULES);
console.log(`\n🔢 Packages to keep (including transitive deps): ${keepSet.size}`);

console.log('\n🔍 Pruning node_modules...\n');
pruneNodeModules(nodeModulesDir, keepSet);

console.log(`\n✅ Pruning complete!`);
console.log(`   Kept: ${stats.kept} packages`);
console.log(`   Removed: ${stats.deleted} packages`);
console.log(`   Space saved: ${formatBytes(stats.savedBytes)}`);
console.log(`   Original size: ${formatBytes(originalSize)}`);
console.log(`   Estimated new size: ${formatBytes(Math.max(0, originalSize - stats.savedBytes))}`);

