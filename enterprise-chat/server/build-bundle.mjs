#!/usr/bin/env node
/**
 * esbuild bundler for the Sally Enterprise server.
 *
 * Bundles all pure-JS dependencies into a single file (dist/bundle.js),
 * which is what the Docker image runs (node dist/app.js).
 *
 * Native modules (pg) are marked external and must remain in node_modules.
 * pdfjs-dist is also external: it is a pure ESM package loaded via a runtime
 * dynamic import() (see src/routes/pandoc.ts) and cannot be bundled here.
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
/** Monorepo workspace package (file:../../packages/agent-loop-sandbox) */
const agentLoopSandboxEntry = path.join(
  __dirname,
  '../../packages/agent-loop-sandbox/dist/index.js',
);

// Native modules that cannot be bundled - they have .node binary files
const nativeModules = [
  'pg',
  'pg-native',
  'pg-hstore',
];

// pdfjs-dist is a pure ESM package loaded at runtime via a
// Function-wrapped dynamic import() in pandoc.ts. esbuild cannot bundle it
// into the CommonJS output, so keep it external and ship it in node_modules.
const externalModules = [
  ...nativeModules,
  'pdfjs-dist',
  // pdf_to_image tool — native .node bindings, loaded at runtime when installed
  '@napi-rs/canvas',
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
    // Keep native modules + pdfjs-dist as external - they cannot be bundled
    external: externalModules,
    alias: {
      'agent-loop-sandbox': agentLoopSandboxEntry,
    },
    logLevel: 'info',
  });

  // Standalone migration entry (run once per deployment, BEFORE starting the
  // app instances). Bundled separately from the app so that running the
  // migration never pulls in the HTTP server.
  await esbuild.build({
    entryPoints: [path.join(srcDir, 'scripts', 'migrate.ts')],
    outfile: path.join(outDir, 'migrate-bundle.js'),
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'cjs',
    sourcemap: false,
    minify: true,
    treeShaking: true,
    external: externalModules,
    alias: {
      'agent-loop-sandbox': agentLoopSandboxEntry,
    },
    logLevel: 'info',
  });

  // Phase 2 可选形态：独立 relay-gateway 进程（docs 12.2），与业务包分开构建，
  // 只带 WS 网关 + DB 依赖，不拉入业务路由。
  await esbuild.build({
    entryPoints: [path.join(srcDir, 'relay-gateway.ts')],
    outfile: path.join(outDir, 'relay-gateway-bundle.js'),
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'cjs',
    sourcemap: false,
    minify: true,
    treeShaking: true,
    external: externalModules,
    alias: {
      'agent-loop-sandbox': agentLoopSandboxEntry,
    },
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

  const migrateContent = `#!/usr/bin/env node
/**
 * Auto-generated migration entry point (built by esbuild).
 */
require('./migrate-bundle');
`;

  fs.writeFileSync(path.join(outDir, 'migrate.js'), migrateContent);

  const relayGatewayContent = `#!/usr/bin/env node
/**
 * Auto-generated relay-gateway entry point (built by esbuild).
 */
require('./relay-gateway-bundle');
`;

  fs.writeFileSync(path.join(outDir, 'relay-gateway.js'), relayGatewayContent);

  console.log('\n✅ Bundle complete!');

  // Report external modules needed at runtime
  console.log('\n📋 External modules needed at runtime:');
  for (const mod of externalModules) {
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
