#!/usr/bin/env node
/**
 * Patch script: change the role of the compression-summary message from
 * 'assistant' to 'user' in published minified bundles.
 *
 * Source (packages/chat-list/types/plugin.tsx, summaryHistory ~line 929):
 *   const summaryMessages: IMessageBody[] = [
 *       { role: 'assistant', content: summaryContent },
 *       ...lastMessages,
 *   ];
 *
 * Minified forms found in built bundles (variable/helper names vary):
 *   sally-chat:  w=[{role:"assistant",content:A}].concat((0,o.A)(y))
 *   office/outlook: w=[{role:"assistant",content:x}].concat((0,o.Z)(y))
 *
 * IMPORTANT: each bundle also contains a DIFFERENT `[{role:"assistant",...}]`
 * (the long-reply chunking continuation):
 *   m=[].concat((0,a.Z)(m),[{role:"assistant",content:g.content||""},{role:"user",content:l}])
 * That one must NOT be changed. The regex below only matches the summary site
 * (single identifier content + `.concat((0,<mod>.<exp>)(...))` spread call),
 * which is unique to the compression code.
 *
 * Usage (in repo):      node enterprise-chat/scripts/patch-compression-role.js
 * Usage (in container): docker cp patch-compression-role.js <container name>:/tmp/
 *                       docker exec <container name> node /tmp/patch-compression-role.js
 */
const fs = require('fs');
const path = require('path');

// Detect the server/public root: inside image it's /app/server/public;
// in the repo it may be <root>/server/public (script in enterprise-chat/scripts)
// or <root>/enterprise-chat/server/public (script copied elsewhere).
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
  'outlook-chat/email-chat-v2'
].map((d) => path.join(PUBLIC, d));

// PATCH_DIRS="/path/a:/path/b" overrides the defaults (colon separated).
const dirs = process.env.PATCH_DIRS
  ? process.env.PATCH_DIRS.split(':').map((d) => path.resolve(d))
  : process.argv.slice(2).length
    ? process.argv.slice(2).map((d) => path.resolve(d))
    : DEFAULT_DIRS;

// Matches ONLY the compression-summary message:
//   [{role:"assistant",content:VAR}].concat((0,mod.EXPORT)(arg))
// - content must be a single identifier (chunking site uses `g.content||""`)
// - followed by the webpack spread-helper call `.concat((0,x.Y)(z))`
// The chunking site `[].concat((0,a.Z)(m),[{role:"assistant",...` does not match.
const SUMMARY_RE = /\[\{role:"assistant",content:(\w+)\}\]\.concat\(\(0,(\w+)\.(\w+)\)\((\w+)\)\)/g;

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
let totalReplaced = 0;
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
    if (!content.includes('role:"assistant",content:')) continue;

    // The regex only matches the summary site (the chunking site cannot match:
    // its content is an expression, not a lone identifier), but we still verify
    // each match sits next to the "[History]\n" prompt concat / the "user"!==
    // role check, as an extra safety net.
    const matches = [...content.matchAll(SUMMARY_RE)];
    const good = matches.filter((m) => {
      const before = content.slice(Math.max(0, m.index - 120), m.index);
      const after = content.slice(m.index + m[0].length, m.index + m[0].length + 120);
      return before.includes('[History]\\n') || after.includes('"user"!==');
    });
    if (good.length === 0 || good.length !== matches.length) {
      if (matches.length > 0) {
        console.warn(`[warn] ${path.relative(ROOT, file)}: ${matches.length} match(es) but only ${good.length} anchored — skipping, please review manually.`);
      }
      continue;
    }

    const newContent = content.replace(
      SUMMARY_RE,
      '[{role:"user",content:$1}].concat((0,$2.$3)($4))'
    );
    fs.writeFileSync(file, newContent);
    console.log(`[patched] ${path.relative(ROOT, file)}`);
    console.log(`    ${good.length} x role:"assistant" -> role:"user" (compression summary)`);
    totalPatched++;
    totalReplaced += good.length;
  }
}
console.log(`\nDone. ${totalPatched} file(s) patched, ${totalReplaced} occurrence(s): summary role assistant -> user.`);
