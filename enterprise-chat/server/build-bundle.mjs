#!/usr/bin/env node
/**
 * esbuild bundler for the Sally Enterprise server.
 *
 * Bundles all pure-JS dependencies into a single file (dist/bundle.js),
 * which is what the Docker image runs (node dist/app.js).
 *
 * Native modules (pg) are marked external and must remain in node_modules.
 *
 * Usage: node build-bundle.mjs
 */

import * as esbuild from 'esbuild';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.join(__dirname, 'src');
const outDir = path.join(__dirname, 'dist');

// Native modules that cannot be bundled - they have .node binary files
const nativeModules = [
  'pg',
  'pg-native',
  'pg-hstore',
];

async function bundle() {
  console.log('🔨 Building Sally Enterprise server bundle with esbuild...');
  console.log(`   Source: ${srcDir}`);
  console.log(`   Output: ${outDir}`);

  // Ensure output directory exists
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  const result = await esbuild.build({
    entryPoints: [path.join(srcDir, 'app.ts')],
    outfile: path.join(outDir, 'bundle.js'),
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'cjs',
    sourcemap: false,
    minify: true,
    treeShaking: true,
    // Keep native modules as external - they need their .node binaries
    external: nativeModules,
    logLevel: 'info',
  });

  // Write a small wrapper that loads the bundle (also copies package.json for version)
  const bundleContent = `#!/usr/bin/env node
/**
 * Auto-generated bundle entry point (built by esbuild).
 */
require('./bundle');
`;

  fs.writeFileSync(path.join(outDir, 'app.js'), bundleContent);

  console.log('\n✅ Bundle complete!');

  // Report native modules needed at runtime
  console.log('\n📋 Native modules needed at runtime:');
  for (const mod of nativeModules) {
    const modPath = path.join(__dirname, 'node_modules', mod);
    if (fs.existsSync(modPath)) {
      console.log(`   - ${mod}: (installed)`);
    } else {
      console.log(`   - ${mod}: (not installed, skipped)`);
    }
  }
}

bundle().catch((err) => {
  console.error('❌ Bundle failed:', err);
  process.exit(1);
});
