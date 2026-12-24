#!/usr/bin/env node
/**
 * Hotfix script (all-in-one): patches published minified bundles in place.
 * Temporary hotfix script for customer environments: no version bump needed, it edits the
 * deployed build artifacts in place.
 *
 * Fix 1: enlarge memory compression max message length
 *   Fixes: a 400 (missing user message) when history compression triggers during tool calls
 *   Replaces: maxMemoryLength||30  -> maxMemoryLength||60  (override with NEW_VALUE)
 *         maxMemoryLength:30}  -> maxMemoryLength:60}
 *
 * Fix 2: change the compression-summary message role from 'assistant' to 'user'
 *   Source: packages/chat-list/types/plugin.tsx summaryHistory ~line 929:
 *     const summaryMessages = [ { role: 'assistant', content: summaryContent }, ...lastMessages ];
 *   Fixes: some servers validate "No user query found in messages" /
 *     "first message must be user", so the compressed summary message must be inserted with the user role.
 *   Replaces (minified; variable names/helper differ per bundle):
 *     w=[{role:"assistant",content:A}].concat((0,o.A)(y))
 *     -> w=[{role:"user",content:A}].concat((0,o.A)(y))
 *   Note: another [{role:"assistant",content:g.content||""},...] in the bundle belongs to the
 *     long-reply chunking logic and must NOT be changed; this script's regex only matches the
 *     summary site (content is a single identifier plus a webpack spread call, with the
 *     [History]\n prompt / a "user"!==" role check around it), so chunking never matches.
 *
 * Usage (in repo):      node enterprise-chat/scripts/patch-hotfix.js
 * Usage (in container): docker cp patch-hotfix.js <container name>:/tmp/
 *                       docker exec <container name> node /tmp/patch-hotfix.js
 *   Optional: PATCH_DIRS or NEW_VALUE env vars, or pass dirs as args.
 *   Idempotent: safe to run multiple times (already-patched = 0 replacements).
 */
const fs = require('fs');
const path = require('path');

const OLD_VALUE = 30;
const NEW_VALUE = parseInt(process.env.NEW_VALUE || '60', 10);

// Works both in the repo (paths relative to enterprise-chat/) and inside
// the Docker image (bundles live at /app/server/public/...).
const IN_CONTAINER = fs.existsSync('/app/server/public');
const ROOT = IN_CONTAINER ? '/app' : path.resolve(__dirname, '..');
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

// ── Fix 1: maxMemoryLength 30 -> NEW_VALUE ──────────────────────────────
const MEMORY_REPLACEMENTS = [
  { from: new RegExp(`maxMemoryLength\\|\\|${OLD_VALUE}`, 'g'), to: `maxMemoryLength||${NEW_VALUE}`, label: `maxMemoryLength||${OLD_VALUE} -> ${NEW_VALUE}` },
  { from: new RegExp(`maxMemoryLength:${OLD_VALUE}\\}`, 'g'), to: `maxMemoryLength:${NEW_VALUE}}`, label: `maxMemoryLength:${OLD_VALUE}} -> ${NEW_VALUE}}` },
];

// ── Fix 2: compression-summary role assistant -> user ───────────────────
// Matches ONLY the summary site: content must be a single identifier (the
// chunking site uses `g.content||""`) followed by the webpack spread-helper
// call `.concat((0,mod.EXPORT)(arg))`. Each match is additionally verified to
// sit next to the "[History]\n" prompt concat or the "user"!== role check.
const SUMMARY_RE = /\[\{role:"assistant",content:(\w+)\}\]\.concat\(\(0,(\w+)\.(\w+)\)\((\w+)\)\)/g;
const SUMMARY_TO = '[{role:"user",content:$1}].concat((0,$2.$3)($4))';

function walk(dir, out) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

let totalFiles = 0;
let memoryReplaced = 0;
let roleReplaced = 0;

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

    let newContent = content;
    const fileLog = [];

    // Fix 1: maxMemoryLength
    if (content.includes('maxMemoryLength')) {
      for (const { from, to, label } of MEMORY_REPLACEMENTS) {
        const matches = newContent.match(from);
        if (matches) {
          fileLog.push(`    ${matches.length} x ${label}`);
          newContent = newContent.replace(from, to);
          memoryReplaced += matches.length;
        }
      }
    }

    // Fix 2: compression-summary role
    if (newContent.includes('role:"assistant",content:')) {
      const matches = [...newContent.matchAll(SUMMARY_RE)];
      const good = matches.filter((m) => {
        const before = newContent.slice(Math.max(0, m.index - 120), m.index);
        const after = newContent.slice(m.index + m[0].length, m.index + m[0].length + 120);
        return before.includes('[History]\\n') || after.includes('"user"!==');
      });
      if (matches.length > 0 && good.length !== matches.length) {
        console.warn(`[warn] ${path.relative(ROOT, file)}: ${matches.length} role match(es) but only ${good.length} anchored — skipping this file, please review manually.`);
      } else if (good.length > 0) {
        fileLog.push(`    ${good.length} x role:"assistant" -> role:"user" (compression summary)`);
        newContent = newContent.replace(SUMMARY_RE, SUMMARY_TO);
        roleReplaced += good.length;
      }
    }

    if (fileLog.length) {
      fs.writeFileSync(file, newContent);
      console.log(`[patched] ${path.relative(ROOT, file)}`);
      fileLog.forEach((l) => console.log(l));
      totalFiles++;
    }
  }
}

console.log(`\nDone. ${totalFiles} file(s) patched.`);
console.log(`  Fix 1: maxMemoryLength ${OLD_VALUE} -> ${NEW_VALUE}: ${memoryReplaced} occurrence(s).`);
console.log(`  Fix 2: summary role assistant -> user: ${roleReplaced} occurrence(s).`);
