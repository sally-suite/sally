#!/usr/bin/env node
/**
 * Patch script: enlarge memory compression max message length in published
 * minified bundles (fixes 400 "no user message" when compression happens
 * during tool-call loops, because the last message is not a user message).
 *
 * Replacements (minified patterns):
 *   maxMemoryLength||30  ->  maxMemoryLength||60
 *   maxMemoryLength:30}  ->  maxMemoryLength:60}
 *
 * Usage (in repo):     node enterprise-chat/scripts/patch-max-memory-length.js
 * Usage (in container): docker compose exec app node /app/scripts/patch-max-memory-length.js
 *   Optional: PATCH_DIRS or NEW_VALUE env vars, or pass dirs as args.
 */
// Works both in the repo (paths relative to enterprise-chat/) and inside
// the Docker image (bundles live at /app/server/public/...).
const fs = require('fs');
const path = require('path');

const OLD_VALUE = 30;
const NEW_VALUE = parseInt(process.env.NEW_VALUE || '60', 10);

const IN_CONTAINER = fs.existsSync('/app/server/public');
const ROOT = IN_CONTAINER ? '/app' : path.resolve(__dirname, '..');

// Detect the server/public root: inside image it's /app/server/public;
// in the repo it may be <root>/server/public (script in enterprise-chat/scripts)
// or <root>/enterprise-chat/server/public (script copied elsewhere).
let PUBLIC;
if (IN_CONTAINER) {
  PUBLIC = '/app/server/public';
} else if (fs.existsSync(path.join(ROOT, 'server/public'))) {
  PUBLIC = path.join(ROOT, 'server/public');
} else {
  PUBLIC = path.join(ROOT, 'enterprise-chat/server/public');
}
const DEFAULT_DIRS = [
  'office-chat/doc-chat',
  'office-chat/sheet-chat',
  'office-chat/slide-chat',
  'outlook-chat/email-read-v2',
  'outlook-chat/email-chat-v2',
].map((d) => path.join(PUBLIC, d));

// PATCH_DIRS="/path/a:/path/b" overrides the defaults (colon separated).
const dirs = process.env.PATCH_DIRS
  ? process.env.PATCH_DIRS.split(':').map((d) => path.resolve(d))
  : process.argv.slice(2).length
    ? process.argv.slice(2).map((d) => path.resolve(d))
    : DEFAULT_DIRS;

const REPLACEMENTS = [
  { from: new RegExp(`maxMemoryLength\\|\\|${OLD_VALUE}`, 'g'), to: `maxMemoryLength||${NEW_VALUE}` },
  { from: new RegExp(`maxMemoryLength:${OLD_VALUE}\\}`, 'g'), to: `maxMemoryLength:${NEW_VALUE}}` },
];

function walk(dir, out) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

let totalPatched = 0;
for (const dir of dirs) {
  if (!fs.existsSync(dir)) {
    console.warn(`[skip] dir not found: ${dir}`);
    continue;
  }
  const files = walk(dir, []).filter((f) => /\.(js|html|css|map)$/.test(f));
  for (const file of files) {
    let content;
    try {
      content = fs.readFileSync(file, 'utf8');
    } catch (e) {
      continue; // non-utf8 (e.g. binary)
    }
    if (!content.includes('maxMemoryLength')) continue;
    let newContent = content;
    const counts = [];
    for (const { from, to } of REPLACEMENTS) {
      const matches = newContent.match(from);
      if (matches) {
        counts.push(`${matches.length} x ${matches[0]} -> ${to}`);
        newContent = newContent.replace(from, to);
      }
    }
    if (counts.length) {
      fs.writeFileSync(file, newContent);
      console.log(`[patched] ${path.relative(ROOT, file)}`);
      counts.forEach((c) => console.log(`    ${c}`));
      totalPatched++;
    }
  }
}
console.log(`\nDone. ${totalPatched} file(s) patched, maxMemoryLength ${OLD_VALUE} -> ${NEW_VALUE}.`);
