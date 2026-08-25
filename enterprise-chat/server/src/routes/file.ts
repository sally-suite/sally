import { FastifyInstance } from 'fastify';
import Project from '../models/projects';
import { spawn } from 'child_process';
import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import {
  getProjectRoot,
  resolveProjectPath,
  validateRealPathWithinProject,
  assertNotProjectRoot
} from '../utils/file-utils';
import { resolveDefaultProjectRoot } from '../utils/default-project-config';
import { PROJECTS_DIR } from '../constants/paths';

const DEFAULT_PROJECT_ID = 0;
const DEFAULT_PROJECT_ROOT = PROJECTS_DIR;

interface FileEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  size?: number;
  lastModified?: number;
}

/**
 * Resolve the project root directory for a given project.
 *
 * - For the default project (id === 0), returns `~/.Sally/data/` directly
 *   without querying the database. This allows the "Default Project" to work
 *   out of the box even when no project record exists in the DB.
 * - For real projects (id > 0), looks up the project in the database and
 *   returns its configured path.
 *
 * @returns The project root directory path (always absolute, already existing)
 * @throws with statusCode property for HTTP error codes
 */
async function resolveProjectRoot(projectId: number, email: string): Promise<string> {
  if (projectId === DEFAULT_PROJECT_ID) {
    // Read the default project root from config file (~/.Sally/config/default-project.json)
    // Falls back to ~/.Sally/data if no custom path is configured
    return await resolveDefaultProjectRoot();
  }

  const project = await Project.findOne({ where: { id: projectId, email } });
  if (!project) {
    const err: any = new Error('Project not found');
    err.statusCode = 404;
    throw err;
  }
  if (!project.path) {
    const err: any = new Error('Project has no local storage path configured');
    err.statusCode = 400;
    throw err;
  }
  return project.path;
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

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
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

    const resolvedPath = resolveProjectPath(root, filePath);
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

    const resolvedPath = resolveProjectPath(root, dirPath);
    const safePath = validateRealPathWithinProject(root, resolvedPath);
    const stat = await fs.stat(safePath);
    if (!stat.isDirectory()) return reply.code(400).send({ code: 400, data: null, message: 'Path is not a directory' });
    await openWithSystemApp(safePath);
    return { code: 0, data: null, message: 'Folder opened successfully' };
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

    const resolvedPath = resolveProjectPath(root, filePath);
    const safePath = validateRealPathWithinProject(root, resolvedPath);
    await fs.unlink(safePath);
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

    const resolvedPath = resolveProjectPath(root, filePath);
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

    const resolvedPath = resolveProjectPath(root, filePath);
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

    const resolvedPath = resolveProjectPath(root, dirPath);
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

    const resolvedPath = resolveProjectPath(root, dirPath);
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

    const resolvedPath = resolveProjectPath(root, dirPath);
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

    const resolvedPath = resolveProjectPath(root, filePath);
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

    const resolvedPath = resolveProjectPath(root, filePath);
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

    const resolvedPath = resolveProjectPath(root, filePath);
    await fs.mkdir(path.dirname(resolvedPath), { recursive: true });
    if (encoding === 'base64') {
      const buffer = Buffer.from(content, 'base64');
      await fs.writeFile(resolvedPath, new Uint8Array(buffer));
    } else {
      await fs.writeFile(resolvedPath, content, 'utf-8');
    }
    return { code: 0, data: null, message: 'File written successfully' };
  });
}