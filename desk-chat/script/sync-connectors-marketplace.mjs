#!/usr/bin/env node
/**
 * Copy connector marketplace into Desk + Enterprise pack slots (gitignored).
 *
 *   CONNECTORS_MARKETPLACE_SOURCE=~/.workbuddy/connectors-marketplace \
 *   CONNECTORS_SYNC_TARGETS=desk,enterprise   (default: both)
 *     node desk-chat/script/sync-connectors-marketplace.mjs
 */
import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');

const DESTS = {
  desk: path.join(REPO_ROOT, 'desk-chat/server/data/connectors-marketplace'),
  enterprise: path.join(REPO_ROOT, 'enterprise-chat/server/seed/connectors-marketplace'),
};

const defaultSource = path.join(os.homedir(), '.workbuddy', 'connectors-marketplace');
const SOURCE = path.resolve(
  (process.env.CONNECTORS_MARKETPLACE_SOURCE || '').trim() || defaultSource
);

const targets = (process.env.CONNECTORS_SYNC_TARGETS || 'desk,enterprise')
  .split(',')
  .map((t) => t.trim().toLowerCase())
  .filter((t) => t === 'desk' || t === 'enterprise');

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const name of fs.readdirSync(src)) {
      if (name === '.DS_Store') continue;
      copyRecursive(path.join(src, name), path.join(dest, name));
    }
    return;
  }
  fs.copyFileSync(src, dest);
}

function syncOne(dest) {
  if (fs.existsSync(dest)) {
    fs.rmSync(dest, { recursive: true, force: true });
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  console.log(`\nCopying marketplace:\n  from: ${SOURCE}\n  to:   ${dest}`);
  copyRecursive(SOURCE, dest);
  const connectors = fs.readdirSync(path.join(dest, 'connectors')).length;
  const icons = fs.readdirSync(path.join(dest, 'icons')).length;
  console.log(`Done. connectors=${connectors} icons=${icons}`);
}

function main() {
  const indexFile = path.join(SOURCE, '.codebuddy-connector', 'connectors.json');
  if (!fs.existsSync(indexFile)) {
    console.error(`Source marketplace missing: ${indexFile}`);
    console.error('Set CONNECTORS_MARKETPLACE_SOURCE or install Workbuddy marketplace.');
    process.exit(1);
  }
  if (targets.length === 0) {
    console.error('CONNECTORS_SYNC_TARGETS must include desk and/or enterprise');
    process.exit(1);
  }
  for (const key of targets) {
    syncOne(DESTS[key]);
  }
}

main();