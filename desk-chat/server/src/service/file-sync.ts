/**
 * Local → Cloud file sync shared core.
 *
 * Pure filesystem logic used by the `/api/file/manifest`, `/api/file/sync-plan`
 * and `/api/file/sync` routes on BOTH servers (desk-chat and enterprise-chat keep
 * an identical copy of this module — same convention as `routes/file.ts`).
 *
 * Responsibilities:
 * - sha256 streaming hashing (manifest / conflict detection)
 * - atomic writes (tmp file in same dir, dot-prefixed so list/watch skip it)
 * - conflict policies: overwrite / backup(suffix) / backup(backups dir) / skip
 * - reserved directory filtering (`wiki`, `backups`)
 */
import { createHash, randomUUID } from 'crypto';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';

/** Directories that are hidden from file listings and never synced into. */
export const RESERVED_DIRS = ['wiki', 'backups'];

/** Per-request caps. */
export const MAX_MANIFEST_ITEMS = 500;
export const MAX_SYNC_FILE_BYTES = 32 * 1024 * 1024; // 32MB raw (base64 fits under the 50MB bodyLimit)

export type SyncConflictPolicy = 'overwrite' | 'backup' | 'skip';
export type SyncBackupMode = 'suffix' | 'dir';
export type SyncStatus = 'created' | 'updated' | 'identical' | 'skipped' | 'stale';

export interface SyncWriteInput {
  /** Absolute destination path (already resolved + validated by the caller). */
  dest: string;
  /** Project root used to make backup paths project-relative. */
  root: string;
  /** Project-relative path of the destination (for the backups/<date>/<runId>/<rel> layout). */
  relPath: string;
  buf: Buffer;
  /** Sender-computed sha256; the actual content hash is cross-checked against it. */
  sha256?: string;
  mtime?: number;
  conflictPolicy: SyncConflictPolicy;
  backupMode: SyncBackupMode;
  runId?: string;
  /** Hash of the cloud file as seen during the plan phase — staleness guard. */
  expectedSha256?: string;
}

export interface SyncWriteResult {
  status: SyncStatus;
  sha256: string;
  size: number;
  /** Project-relative backup path (backup policies only). */
  backupPath?: string;
  error?: string;
}

// ── path / visibility helpers ────────────────────────────────────────────

export function isHiddenName(name: string): boolean {
  return name.startsWith('.');
}

export function isReservedDir(name: string): boolean {
  return RESERVED_DIRS.includes(name);
}

export function isVisibleEntry(name: string, isDirectory: boolean): boolean {
  return !isHiddenName(name) && !(isDirectory && isReservedDir(name));
}

/** True when any path segment is hidden or a reserved directory. */
export function relativePathIsHiddenOrReserved(relPath: string): boolean {
  return relPath.split('/').some((part) => isHiddenName(part) || isReservedDir(part));
}

/**
 * Normalize a project-relative path: unify separators, drop leading slashes,
 * and remove ALL traversal segments (`..`) at the segment level. This handles
 * encoded / mixed-separator variants (`..\\`, `a/../..`, etc.) that a simple
 * string replace would miss. `.` and empty segments are dropped too.
 */
export function normalizeRelPath(p: string): string {
  const clean = (p || '').trim().replace(/\\/g, '/');
  const out: string[] = [];
  for (const seg of clean.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      out.pop(); // never escape the root; drop the parent segment instead
      continue;
    }
    out.push(seg);
  }
  return out.join('/');
}

export function isSubPathOf(root: string, child: string): boolean {
  const r = path.resolve(root);
  const c = path.resolve(child);
  if (!(c === r || c.startsWith(r + path.sep))) return false;
  // Symlink guard: resolve the deepest existing ancestor of `child` and make
  // sure the realpath still lives inside the (realpath'd) root. A symlink
  // inside the project could otherwise point at /etc/passwd and pass the
  // purely lexical check above.
  try {
    const realRoot = fs.realpathSync(r);
    let probe = c;
    let tail: string[] = [];
    // Walk up until we find an existing ancestor (the file itself may not exist yet).
    for (;;) {
      try {
        const realProbe = fs.realpathSync(probe);
        const realTarget = tail.length
          ? path.join(realProbe, ...tail.reverse())
          : realProbe;
        return realTarget === realRoot || realTarget.startsWith(realRoot + path.sep);
      } catch (err: any) {
        if (err?.code !== 'ENOENT') return false;
        tail.push(path.basename(probe));
        const parent = path.dirname(probe);
        if (parent === probe) return false;
        probe = parent;
      }
    }
  } catch {
    return false;
  }
}

// ── hashing ──────────────────────────────────────────────────────────────

/**
 * Decode a base64 payload with a size pre-check BEFORE allocating the Buffer.
 * base64 expands data by ~4/3, so `content.length * 3 / 4` is an upper bound
 * of the decoded size. Rejecting oversized strings up front prevents an OOM
 * DoS where a huge body is allocated before any length check can run.
 * Returns null when the payload would exceed `maxBytes`.
 */
export function safeBase64Decode(content: string, maxBytes: number): Buffer | null {
  if (typeof content !== 'string' || content.length === 0) return null;
  // Upper bound of decoded size (ignores padding/whitespace nuance — safe over-estimate).
  const estimated = Math.floor((content.length * 3) / 4);
  if (estimated > maxBytes) return null;
  const buf = Buffer.from(content, 'base64');
  if (buf.length > maxBytes) return null;
  return buf;
}

export function hashBuffer(buf: Buffer): string {
  return createHash('sha256').update(buf as any).digest('hex');
}

export async function hashFile(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk as any));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

export async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fsp.access(filePath);
    return true;
  } catch {
    return false;
  }
}

// ── write / backup helpers ──────────────────────────────────────────────

/** Atomic write: dot-prefixed tmp in the same directory, then rename. */
export async function atomicWrite(dest: string, buf: Buffer): Promise<void> {
  await fsp.mkdir(path.dirname(dest), { recursive: true });
  const tmp = path.join(
    path.dirname(dest),
    `.${path.basename(dest)}.${randomUUID()}.sync.tmp`,
  );
  await fsp.writeFile(tmp, new Uint8Array(buf));
  await fsp.rename(tmp, dest);
}

export function nowStamp(): { date: string; time: string } {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const time = `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return { date, time };
}

/** Same-directory suffix backup: `docs/a.xlsx` → `docs/a.20261115-103012.xlsx`. */
export function suffixDest(dest: string, stamp: string): string {
  const dir = path.dirname(dest);
  const base = path.basename(dest);
  const ext = path.extname(base);
  const stem = ext ? base.slice(0, -ext.length) : base;
  return path.join(dir, `${stem}.${stamp}${ext}`);
}

/**
 * Timestamp-grouped backup layout: `<root>/backups/YYYY-MM-DD-HHmmss/<relPath>`.
 * Simplified from the previous date/runId structure to reduce directory depth.
 *
 * SECURITY: `runId` is sanitized to prevent path injection — any `..` or `/`
 * segments are stripped, and only alphanumeric + `-` are allowed.
 */
export function backupsDest(root: string, relPath: string, runId: string): string {
  const clean = normalizeRelPath(relPath) || 'file';
  // Sanitize runId: only allow alphanumeric, dash, underscore. Reject anything
  // that looks like a path traversal attempt.
  const safeRunId = (runId || 'run').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'run';
  return path.join(root, 'backups', safeRunId, clean);
}

/**
 * Append `-1/-2/...` until a path is free (parallel-run collision guard).
 * Falls back to a randomUUID suffix when the numeric range is exhausted —
 * note a tiny TOCTOU window remains between the exists-check and the write;
 * callers use rename/copyFile which fail loudly rather than silently corrupt.
 */
export async function uniqueDest(candidate: string): Promise<string> {
  if (!(await fileExists(candidate))) return candidate;
  const dir = path.dirname(candidate);
  const base = path.basename(candidate);
  const ext = path.extname(base);
  const stem = ext ? base.slice(0, -ext.length) : base;
  for (let i = 1; i < 1000; i++) {
    const next = path.join(dir, `${stem}-${i}${ext}`);
    if (!(await fileExists(next))) return next;
  }
  return path.join(dir, `${stem}-${randomUUID()}${ext}`);
}

// ── manifest collection (desk `/manifest`) ────────────────────────────────

export interface SyncManifestItem {
  path: string; // project-relative
  size: number;
  mtime: number;
  sha256: string;
}

export interface ManifestError {
  path: string;
  reason: string;
}

async function collectDir(
  root: string,
  dir: string,
  out: SyncManifestItem[],
  skipped: ManifestError[],
  errors: ManifestError[],
  cap: number,
): Promise<void> {
  let items;
  try {
    items = await fsp.readdir(dir, { withFileTypes: true });
  } catch (err: any) {
    errors.push({ path: normalizeRelPath(path.relative(root, dir)), reason: err?.message || 'EACCES' });
    return;
  }
  for (const item of items) {
    const full = path.join(dir, item.name);
    const rel = normalizeRelPath(path.relative(root, full));
    
    // SECURITY: Use lstat to detect symlinks without following them.
    // Symlinks can escape the project root or create infinite loops.
    let lstat: fs.Stats;
    try {
      lstat = await fsp.lstat(full);
    } catch (err: any) {
      errors.push({ path: rel, reason: err?.message || 'lstat failed' });
      continue;
    }
    
    // Skip symlinks entirely to prevent escape/loop attacks
    if (lstat.isSymbolicLink()) {
      skipped.push({ path: rel, reason: 'symlink' });
      continue;
    }
    
    if (!isVisibleEntry(item.name, lstat.isDirectory())) {
      skipped.push({ path: rel, reason: lstat.isDirectory() ? 'reserved-directory' : 'hidden' });
      continue;
    }
    if (lstat.isDirectory()) {
      await collectDir(root, full, out, skipped, errors, cap);
      continue;
    }
    if (out.length >= cap) {
      skipped.push({ path: rel, reason: 'limit-reached' });
      continue;
    }
    try {
      const st = await fsp.stat(full);
      const sha256 = await hashFile(full);
      out.push({ path: rel, size: st.size, mtime: st.mtimeMs, sha256 });
    } catch (err: any) {
      errors.push({ path: rel, reason: err?.message || 'ENOENT' });
    }
  }
}

/** Expand explicit file paths + recursive directory paths into a manifest. */
export async function collectManifest(
  root: string,
  filePaths: string[],
  dirPaths: string[],
): Promise<{ items: SyncManifestItem[]; skipped: ManifestError[]; errors: ManifestError[] }> {
  const items: SyncManifestItem[] = [];
  const skipped: ManifestError[] = [];
  const errors: ManifestError[] = [];
  const resolve = (p: string) =>
    path.isAbsolute(p) ? p : path.join(root, p.replace(/^\/+/, ''));

  const visit = async (candidates: string[]) => {
    for (const p of candidates) {
      const abs = resolve(p);
      if (!isSubPathOf(root, abs)) {
        skipped.push({ path: p, reason: 'outside-project' });
        continue;
      }
      try {
        const st = await fsp.stat(abs);
        if (st.isDirectory()) {
          await collectDir(root, abs, items, skipped, errors, MAX_MANIFEST_ITEMS);
        } else {
          if (items.length >= MAX_MANIFEST_ITEMS) {
            skipped.push({ path: normalizeRelPath(path.relative(root, abs)), reason: 'limit-reached' });
            continue;
          }
          const rel = normalizeRelPath(path.relative(root, abs));
          const sha256 = await hashFile(abs);
          items.push({ path: rel, size: st.size, mtime: st.mtimeMs, sha256 });
        }
      } catch (err: any) {
        errors.push({ path: p, reason: err?.message || 'ENOENT' });
      }
    }
  };

  await visit(filePaths || []);
  await visit(dirPaths || []);
  return { items, skipped, errors };
}

// ── plan (enterprise `/sync-plan`) ────────────────────────────────────────

export type SyncAction = 'create' | 'identical' | 'conflict' | 'invalid';

export interface SyncPlanEntry {
  path: string; // original project-relative path
  targetPath: string; // target-project-relative path (join(targetDir, path))
  action: SyncAction;
  existing: { size: number; sha256: string; mtime: number } | null;
  reason?: string;
}

export interface SyncPlanInput {
  root: string;
  targetDir: string;
  items: SyncManifestItem[];
  /** Resolve a project-relative path to an absolute path (sandbox-aware). Throws for traversal. */
  resolve: (targetPath: string) => string;
}

export async function buildSyncPlan(input: SyncPlanInput): Promise<SyncPlanEntry[]> {
  const entries: SyncPlanEntry[] = [];
  for (const item of input.items || []) {
    const raw = normalizeRelPath(path.join(input.targetDir || '', item.path));
    let dest: string;
    let targetPath = raw;
    try {
      dest = input.resolve(raw);
      targetPath = normalizeRelPath(path.relative(input.root, dest)) || raw;
    } catch (err: any) {
      entries.push({ path: item.path, targetPath: raw, action: 'invalid', existing: null, reason: err?.message || 'invalid-path' });
      continue;
    }
    if (relativePathIsHiddenOrReserved(targetPath)) {
      entries.push({ path: item.path, targetPath, action: 'invalid', existing: null, reason: 'reserved-path' });
      continue;
    }
    if (!(await fileExists(dest))) {
      entries.push({ path: item.path, targetPath, action: 'create', existing: null });
      continue;
    }
    try {
      const st = await fsp.stat(dest);
      if (st.isDirectory()) {
        entries.push({ path: item.path, targetPath, action: 'invalid', existing: null, reason: 'target-is-directory' });
        continue;
      }
      const oldSha = await hashFile(dest);
      if (oldSha === (item.sha256 || '').toLowerCase()) {
        entries.push({ path: item.path, targetPath, action: 'identical', existing: { size: st.size, sha256: oldSha, mtime: st.mtimeMs } });
      } else {
        entries.push({ path: item.path, targetPath, action: 'conflict', existing: { size: st.size, sha256: oldSha, mtime: st.mtimeMs } });
      }
    } catch (err: any) {
      entries.push({ path: item.path, targetPath, action: 'invalid', existing: null, reason: err?.message || 'ENOENT' });
    }
  }
  return entries;
}

// ── receive (both servers `/sync`) ────────────────────────────────────────

export async function writeSyncedFile(input: SyncWriteInput): Promise<SyncWriteResult> {
  const { dest, root, relPath, buf, mtime, conflictPolicy = 'backup', backupMode = 'dir', runId, expectedSha256 } = input;

  const incomingSha = (input.sha256 || hashBuffer(buf)).toLowerCase();
  if (input.sha256 && incomingSha !== hashBuffer(buf)) {
    return { status: 'stale', sha256: incomingSha, size: buf.length, error: 'sha256 mismatch (corrupt transfer)' };
  }

  if (relativePathIsHiddenOrReserved(normalizeRelPath(relPath))) {
    return { status: 'skipped', sha256: incomingSha, size: buf.length, error: 'reserved-path' };
  }
  if (!isSubPathOf(root, dest)) {
    return { status: 'skipped', sha256: incomingSha, size: buf.length, error: 'outside-project' };
  }

  let exists = false;
  let isDir = false;
  try {
    const st = await fsp.stat(dest);
    exists = true;
    isDir = st.isDirectory();
  } catch {
    /* not present */
  }

  if (isDir) {
    return { status: 'skipped', sha256: incomingSha, size: buf.length, error: 'target-is-directory' };
  }

  let backupRel: string | undefined;
  let status: SyncStatus;

  if (!exists) {
    await atomicWrite(dest, buf);
    status = 'created';
  } else {
    const oldSha = await hashFile(dest);
    if (oldSha === incomingSha) {
      status = 'identical'; // skip write + backup entirely
    } else if (expectedSha256 && expectedSha256.toLowerCase() !== oldSha) {
      status = 'stale'; // cloud file changed since the plan phase → caller should re-plan
    } else if (conflictPolicy === 'skip') {
      status = 'skipped';
    } else if (conflictPolicy === 'overwrite') {
      await atomicWrite(dest, buf);
      status = 'updated';
    } else {
      // backup then write
      const stamp = nowStamp();
      // Generate timestamp in YYYY-MM-DD-HHmmss format for backup directory
      const timestamp = `${stamp.date.slice(0, 4)}-${stamp.date.slice(4, 6)}-${stamp.date.slice(6, 8)}-${stamp.time}`;
      let backupAbs: string;
      if (backupMode === 'suffix') {
        backupAbs = await uniqueDest(suffixDest(dest, `${stamp.date}-${stamp.time}`));
      } else {
        backupAbs = await uniqueDest(
          backupsDest(root, relPath, runId || timestamp),
        );
      }
      // SECURITY: ensure backup destination is inside the project root
      // (backupsDest sanitizes runId, but defense-in-depth).
      if (!isSubPathOf(root, backupAbs)) {
        return { status: 'skipped', sha256: incomingSha, size: buf.length, error: 'backup-outside-project' };
      }
      await fsp.mkdir(path.dirname(backupAbs), { recursive: true });
      try {
        await fsp.rename(dest, backupAbs);
      } catch {
        await fsp.copyFile(dest, backupAbs);
        await fsp.unlink(dest).catch(() => {});
      }
      await atomicWrite(dest, buf);
      backupRel = normalizeRelPath(path.relative(root, backupAbs));
      status = 'updated';
    }
  }

  if (mtime && mtime > 0) {
    try {
      const at = new Date(mtime);
      await fsp.utimes(dest, at, at);
    } catch { /* ignore */ }
  }

  return { status, sha256: incomingSha, size: buf.length, backupPath: backupRel };
}
