import { FastifyInstance } from 'fastify';
import { invalidateDocumentShareForFilePath } from '../service/document-share';
import { spawn } from 'child_process';
import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';

import { buildCorsHeaders } from '../utils/cors';
import {
  validateRealPathWithinProject,
  assertNotProjectRoot
} from '../utils/file-utils';
import {
  resolveProjectRootForUser,
  resolveSandboxPath
} from '../utils/sandbox';
import {
  buildSyncPlan,
  writeSyncedFile,
  normalizeRelPath,
  isSubPathOf,
  relativePathIsHiddenOrReserved,
  safeBase64Decode,
  MAX_MANIFEST_ITEMS,
  MAX_SYNC_FILE_BYTES,
  type SyncConflictPolicy,
  type SyncBackupMode,
} from '../service/file-sync';
import { assertProjectAccess } from '../service/project-access';

interface FileEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  size?: number;
  lastModified?: number;
}

/**
 * Resolve the project root directory for a given project (enterprise).
 *
 * Delegates to the sandbox utility which enforces per-user confinement:
 * - Default project (id === 0) → {DATA_DIR}/workspaces/{user}/default/
 * - Real projects → the project's stored path, which must be inside the
 *   user's sandbox; otherwise 403.
 *
 * @returns The project root directory path (always absolute, already existing)
 * @throws with statusCode property for HTTP error codes
 */
async function resolveProjectRoot(projectId: number, email: string): Promise<string> {
  return await resolveProjectRootForUser(projectId, email);
}

const DEFAULT_PROJECT_ID = 0;

/**
 * Assert the caller may write files into a project through the sync endpoints.
 *
 * The default project (id === 0) has no database row: it is a per-user private
 * workspace that `resolveProjectRootForUser` maps to `{sandbox}/default`, so the
 * requester is its owner by definition and there is no membership to assert.
 * Calling `assertProjectAccess(0, ...)` would 404 with "Project not found"
 * because `getProjectAccess` rejects ids <= 0.
 *
 * Mirrors `assertShareLinkOwner` in service/document-share.ts.
 */
async function assertSyncAccess(projectId: number, email: string): Promise<void> {
  const id = Number(projectId);
  if (id === DEFAULT_PROJECT_ID) return;
  await assertProjectAccess(id, email, 'editor');
}

function sendSse(raw: any, type: string, data: any) {
  raw.write(`event: ${type}\n`);
  raw.write(`data: ${JSON.stringify(data)}\n\n`);
}

function openWithSystemApp(filePath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const command = process.platform === 'darwin'
      ? 'open'
      : process.platform === 'win32'
        ? 'rundll32.exe'
        : 'xdg-open';
    const args = process.platform === 'win32'
      ? ['url.dll,FileProtocolHandler', filePath]
      : [filePath];
    const child = spawn(command, args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });

    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });
}

async function readDirRecursive(dir: string, root: string): Promise<FileEntry[]> {
  const entries: FileEntry[] = [];
  const items = await fs.readdir(dir, { withFileTypes: true });
  for (const item of items) {
    // skip hidden files/directories
    if (item.name.startsWith('.')) continue;
    // skip wiki directory
    if (item.name === 'wiki' && item.isDirectory()) continue;
    const fullPath = path.join(dir, item.name);
    const relativePath = path.relative(root, fullPath);
    const entry: FileEntry = { name: item.name, path: relativePath, isDirectory: item.isDirectory() };
    if (!item.isDirectory()) {
      try {
        const stat = await fs.stat(fullPath);
        entry.size = stat.size;
        entry.lastModified = stat.mtimeMs;
      } catch { /* ignore */ }
    }
    entries.push(entry);
    if (item.isDirectory()) {
      const subEntries = await readDirRecursive(fullPath, root);
      entries.push(...subEntries);
    }
  }
  return entries;
}

export async function fileRoutes(fastify: FastifyInstance) {
  // GET /api/file/watch?projectId=1
  fastify.get('/watch', async (request, reply) => {
    console.log('file watch request', request.query);
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId } = request.query as any;
    if (projectId === undefined || projectId === null || projectId === '') return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId), email);
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const rootStat = await fs.stat(root);
    if (!rootStat.isDirectory()) return reply.code(400).send({ code: 400, data: null, message: 'Project path is not a directory' });

    // reply.raw.writeHead() hijacks the reply and bypasses @fastify/cors, so
    // CORS headers must be added manually (same as /api/chat_proxy).
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      ...buildCorsHeaders(request),
    });
    reply.raw.flushHeaders?.();

    let closed = false;
    let watcher: fsSync.FSWatcher | null = null;
    const heartbeat = setInterval(() => {
      if (!closed) sendSse(reply.raw, 'ping', { time: Date.now() });
    }, 25000);

    const close = () => {
      closed = true;
      clearInterval(heartbeat);
      watcher?.close();
      watcher = null;
    };

    try {
      watcher = fsSync.watch(root, { recursive: true }, (eventType, filename) => {
        if (closed) return;
        const relativePath = filename ? filename.toString().replace(/\\/g, '/') : '';
        if (relativePath.split('/').some((part) => part.startsWith('.') || part === 'wiki')) return;
        sendSse(reply.raw, 'change', {
          eventType,
          path: relativePath,
          time: Date.now(),
        });
      });
      sendSse(reply.raw, 'ready', { time: Date.now() });
    } catch (error) {
      close();
      sendSse(reply.raw, 'error', { message: error instanceof Error ? error.message : 'Failed to watch project files' });
      reply.raw.end();
      return;
    }

    request.raw.on('close', close);
  });

  // POST /api/file/open
  fastify.post('/open', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, filePath } = request.body as any;
    if ((projectId === undefined || projectId === null || projectId === '') || !filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId), email);
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolvedPath = resolveSandboxPath(root, filePath);
    const safePath = validateRealPathWithinProject(root, resolvedPath);
    await fs.stat(safePath);
    await openWithSystemApp(safePath);
    return { code: 0, data: null, message: 'Opened successfully' };
  });

  // POST /api/file/open-folder
  fastify.post('/open-folder', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, dirPath } = request.body as any;
    if ((projectId === undefined || projectId === null || projectId === '') || !dirPath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or dirPath' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId), email);
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolvedPath = resolveSandboxPath(root, dirPath);
    const safePath = validateRealPathWithinProject(root, resolvedPath);
    const stat = await fs.stat(safePath);
    if (!stat.isDirectory()) return reply.code(400).send({ code: 400, data: null, message: 'Path is not a directory' });
    await openWithSystemApp(safePath);
    return { code: 0, data: null, message: 'Folder opened successfully' };
  });

  // POST /api/file/rename — move file within project sandbox; invalidates document share links on old path
  fastify.post('/rename', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, fromPath, toPath } = request.body as {
      projectId?: number;
      fromPath?: string;
      toPath?: string;
    };
    if (
      projectId === undefined ||
      projectId === null ||
      projectId === '' ||
      !fromPath?.trim() ||
      !toPath?.trim()
    ) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId, fromPath, or toPath' });
    }
    if (fromPath.trim() === toPath.trim()) {
      return reply.code(400).send({ code: 400, data: null, message: 'Paths must differ' });
    }

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId), email);
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const fromResolved = resolveSandboxPath(root, fromPath.trim());
    const toResolved = resolveSandboxPath(root, toPath.trim());
    const fromSafe = validateRealPathWithinProject(root, fromResolved);
    const toSafe = validateRealPathWithinProject(root, toResolved);
    try {
      await fs.access(toSafe);
      return reply.code(409).send({ code: 409, data: null, message: 'Target path already exists' });
    } catch {
      // expected when target is free
    }
    await fs.mkdir(path.dirname(toSafe), { recursive: true });
    await fs.rename(fromSafe, toSafe);
    try {
      await invalidateDocumentShareForFilePath(Number(projectId), fromPath.trim());
    } catch (err) {
      request.log.warn(err, 'invalidate document share after file rename failed');
    }
    return { code: 0, data: { fromPath: fromPath.trim(), toPath: toPath.trim() }, message: 'File renamed successfully' };
  });

  // POST /api/file/delete
  fastify.post('/delete', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, filePath } = request.body as any;
    if ((projectId === undefined || projectId === null || projectId === '') || !filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId), email);
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolvedPath = resolveSandboxPath(root, filePath);
    const safePath = validateRealPathWithinProject(root, resolvedPath);
    await fs.unlink(safePath);
    try {
      await invalidateDocumentShareForFilePath(Number(projectId), filePath);
    } catch (err) {
      request.log.warn(err, 'invalidate document share after file delete failed');
    }
    return { code: 0, data: null, message: 'File deleted successfully' };
  });

  // POST /api/file/download_url
  fastify.post('/download_url', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, filePath } = request.body as any;
    if ((projectId === undefined || projectId === null || projectId === '') || !filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId), email);
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolvedPath = resolveSandboxPath(root, filePath);
    await fs.access(resolvedPath);
    return { code: 0, data: { url: `file://${resolvedPath}` }, message: '' };
  });

  // POST /api/file/exists
  fastify.post('/exists', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, filePath } = request.body as any;
    if ((projectId === undefined || projectId === null || projectId === '') || !filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId), email);
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolvedPath = resolveSandboxPath(root, filePath);
    try {
      await fs.access(resolvedPath);
      return { code: 0, data: { exists: true }, message: '' };
    } catch {
      return { code: 0, data: { exists: false }, message: '' };
    }
  });

  // POST /api/file/list
  fastify.post('/list', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, dirPath = '/', recursive = false } = request.body as any;
    if (projectId === undefined || projectId === null || projectId === '') return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId), email);
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolvedPath = resolveSandboxPath(root, dirPath);
    const stat = await fs.stat(resolvedPath);
    if (!stat.isDirectory()) return reply.code(400).send({ code: 400, data: null, message: 'Path is not a directory' });
    let entries: FileEntry[];
    if (recursive) {
      entries = await readDirRecursive(resolvedPath, root);
    } else {
      const items = await fs.readdir(resolvedPath, { withFileTypes: true });
      entries = items
        .filter((item) => !item.name.startsWith('.') && !(item.name === 'wiki' && item.isDirectory()))
        .map((item) => {
          const fullPath = path.join(resolvedPath, item.name);
          const relativePath = path.relative(root, fullPath);
          const entry: FileEntry = { name: item.name, path: relativePath, isDirectory: item.isDirectory() };
          if (!item.isDirectory()) {
            try {
              const s = fsSync.statSync(fullPath);
              entry.size = s.size;
              entry.lastModified = s.mtimeMs;
            } catch { /* ignore */ }
          }
          return entry;
        });
    }
    return { code: 0, data: { entries }, message: '' };
  });

  // POST /api/file/mkdir
  fastify.post('/mkdir', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, dirPath } = request.body as any;
    if ((projectId === undefined || projectId === null || projectId === '') || !dirPath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or dirPath' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId), email);
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolvedPath = resolveSandboxPath(root, dirPath);
    await fs.mkdir(resolvedPath, { recursive: true });
    return { code: 0, data: null, message: 'Directory created successfully' };
  });

  // POST /api/file/rmdir
  fastify.post('/rmdir', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, dirPath, recursive = false } = request.body as any;
    if ((projectId === undefined || projectId === null || projectId === '') || !dirPath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or dirPath' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId), email);
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolvedPath = resolveSandboxPath(root, dirPath);
    const safePath = validateRealPathWithinProject(root, resolvedPath);
    assertNotProjectRoot(root, safePath);
    await fs.rm(safePath, { recursive, force: true });
    return { code: 0, data: null, message: 'Directory removed successfully' };
  });

  // POST /api/file/stat
  fastify.post('/stat', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, filePath } = request.body as any;
    if ((projectId === undefined || projectId === null || projectId === '') || !filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId), email);
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolvedPath = resolveSandboxPath(root, filePath);
    const stat = await fs.stat(resolvedPath);
    const relativePath = path.relative(root, resolvedPath);
    if (stat.isDirectory()) {
      const items = await fs.readdir(resolvedPath, { withFileTypes: true });
      const entries: FileEntry[] = items
        .filter((item) => !item.name.startsWith('.') && !(item.name === 'wiki' && item.isDirectory()))
        .map((item) => {
          const fullPath = path.join(resolvedPath, item.name);
          const relPath = path.relative(root, fullPath);
          const entry: FileEntry = { name: item.name, path: relPath, isDirectory: item.isDirectory() };
          if (!item.isDirectory()) {
            try {
              const s = fsSync.statSync(fullPath);
              entry.size = s.size;
              entry.lastModified = s.mtimeMs;
            } catch { /* ignore */ }
          }
          return entry;
        });
      return {
        code: 0,
        data: {
          name: path.basename(resolvedPath),
          path: relativePath,
          isDirectory: true,
          entries,
        },
        message: '',
      };
    }
    return {
      code: 0,
      data: {
        name: path.basename(resolvedPath),
        path: relativePath,
        size: stat.size,
        lastModified: stat.mtimeMs,
        isDirectory: false,
        mimeType: 'application/octet-stream',
      },
      message: '',
    };
  });

  // POST /api/file/read
  fastify.post('/read', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, filePath, encoding = 'utf-8' } = request.body as any;
    if ((projectId === undefined || projectId === null || projectId === '') || !filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId), email);
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolvedPath = resolveSandboxPath(root, filePath);
    if (encoding === 'base64') {
      const buffer = await fs.readFile(resolvedPath);
      const content = buffer.toString('base64');
      return { code: 0, data: { content, encoding: 'base64', size: buffer.length }, message: '' };
    } else {
      const content = await fs.readFile(resolvedPath, 'utf-8');
      return { code: 0, data: { content, encoding: 'utf-8', size: Buffer.byteLength(content, 'utf-8') }, message: '' };
    }
  });

  // POST /api/file/project-path
  fastify.post('/project-path', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId } = request.body as any;
    if (projectId === undefined || projectId === null || projectId === '') return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId), email);
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolved = path.resolve(root);
    return { code: 0, data: { path: resolved }, message: '' };
  });

  // POST /api/file/write
  fastify.post('/write', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, filePath, content, encoding = 'utf-8' } = request.body as any;
    if ((projectId === undefined || projectId === null || projectId === '') || !filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });
    if (content === undefined || content === null) return reply.code(400).send({ code: 400, data: null, message: 'Missing content' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId), email);
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolvedPath = resolveSandboxPath(root, filePath);
    await fs.mkdir(path.dirname(resolvedPath), { recursive: true });
    if (encoding === 'base64') {
      const buffer = Buffer.from(content, 'base64');
      await fs.writeFile(resolvedPath, new Uint8Array(buffer));
    } else {
      await fs.writeFile(resolvedPath, content, 'utf-8');
    }
    return { code: 0, data: null, message: 'File written successfully' };
  });

  // ── sync: sync-plan / sync ─────────────────────────────────────────────

  // POST /api/file/sync-plan — compare hashes, return diff plan (no bytes transferred)
  fastify.post('/sync-plan', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, targetDir = '', items = [] } = request.body as any;
    if (projectId === undefined || projectId === null || projectId === '') {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });
    }
    if (!Array.isArray(items)) {
      return reply.code(400).send({ code: 400, data: null, message: 'items must be an array' });
    }
    if (items.length > MAX_MANIFEST_ITEMS) {
      return reply.code(400).send({ code: 400, data: null, message: `Too many items (max ${MAX_MANIFEST_ITEMS})` });
    }
    if (targetDir !== '' && (typeof targetDir !== 'string' || targetDir.length > 4096)) {
      return reply.code(400).send({ code: 400, data: null, message: 'Invalid targetDir' });
    }

    // Require editor permission for sync (write operation). Skipped for the
    // default project (id 0), which is the caller's own sandbox.
    try {
      await assertSyncAccess(Number(projectId), email);
    } catch (err: any) {
      return reply.code(err.statusCode || 403).send({ code: err.statusCode || 403, data: null, message: err.message });
    }

    let root: string;
    try {
      root = await resolveProjectRootForUser(Number(projectId), email);
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const entries = await buildSyncPlan({
      root,
      targetDir,
      items,
      resolve: (relPath) => resolveSandboxPath(root, relPath),
    });

    const summary = { create: 0, identical: 0, conflict: 0, invalid: 0 };
    for (const e of entries) {
      summary[e.action]++;
    }
    return { code: 0, data: { entries, summary }, message: '' };
  });

  // POST /api/file/sync — receive a synced file
  fastify.post('/sync', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const {
      projectId, filePath, targetDir = '', content, sha256, size, mtime,
      conflictPolicy = 'backup', backupMode = 'dir', runId, expectedSha256,
    } = request.body as any;
    if (projectId === undefined || projectId === null || projectId === '') {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });
    }
    if (!filePath || typeof filePath !== 'string') {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing filePath' });
    }
    if (!content || typeof content !== 'string') {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing content' });
    }
    if (!['overwrite', 'backup', 'skip'].includes(conflictPolicy)) {
      return reply.code(400).send({ code: 400, data: null, message: 'Invalid conflictPolicy' });
    }
    if (!['suffix', 'dir'].includes(backupMode)) {
      return reply.code(400).send({ code: 400, data: null, message: 'Invalid backupMode' });
    }
    if (targetDir !== '' && (typeof targetDir !== 'string' || targetDir.length > 4096)) {
      return reply.code(400).send({ code: 400, data: null, message: 'Invalid targetDir' });
    }

    // Require editor permission for sync (write operation). Skipped for the
    // default project (id 0), which is the caller's own sandbox.
    try {
      await assertSyncAccess(Number(projectId), email);
    } catch (err: any) {
      return reply.code(err.statusCode || 403).send({ code: err.statusCode || 403, data: null, message: err.message });
    }

    let root: string;
    try {
      root = await resolveProjectRootForUser(Number(projectId), email);
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    // Size-checked BEFORE allocation to avoid an OOM DoS from a huge base64 body.
    const buf = safeBase64Decode(content, MAX_SYNC_FILE_BYTES);
    if (!buf) {
      return reply.code(413).send({ code: 413, data: null, message: 'File too large (max 32MB)' });
    }

    const relPath = normalizeRelPath(path.join(targetDir, filePath));
    if (relativePathIsHiddenOrReserved(relPath)) {
      return reply.code(400).send({ code: 400, data: null, message: 'Reserved path' });
    }
    const dest = resolveSandboxPath(root, relPath);
    if (!isSubPathOf(root, dest)) {
      return reply.code(403).send({ code: 403, data: null, message: 'Path traversal' });
    }

    const result = await writeSyncedFile({
      dest, root, relPath, buf, sha256, mtime,
      conflictPolicy: conflictPolicy as SyncConflictPolicy,
      backupMode: backupMode as SyncBackupMode,
      runId, expectedSha256,
    });
    return { code: 0, data: result, message: '' };
  });
}