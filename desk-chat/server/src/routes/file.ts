import { FastifyInstance } from 'fastify';
import Project from '../models/projects';
import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import { getProjectRoot, resolveProjectPath, validateRealPathWithinProject, assertNotProjectRoot } from '../utils/file-utils';

interface FileEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  size?: number;
  lastModified?: number;
}

async function readDirRecursive(dir: string, root: string): Promise<FileEntry[]> {
  const entries: FileEntry[] = [];
  const items = await fs.readdir(dir, { withFileTypes: true });
  for (const item of items) {
    const fullPath = path.join(dir, item.name);
    const relativePath = '/' + path.relative(root, fullPath);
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
  // POST /api/file/delete
  fastify.post('/delete', async (request, reply) => {
    const email = request.headers['email'] || request.headers['user-email'] || 'empty';
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, filePath } = request.body as any;
    if (!projectId || !filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });
    const project = await Project.findOne({ where: { id: projectId, email } });
    if (!project) return reply.code(404).send({ code: 404, data: null, message: 'Project not found' });
    if (!project.path) return reply.code(400).send({ code: 400, data: null, message: 'Project has no local storage path configured' });
    const root = getProjectRoot(project);
    const resolvedPath = resolveProjectPath(root, filePath);
    const safePath = validateRealPathWithinProject(root, resolvedPath);
    await fs.unlink(safePath);
    return { code: 0, data: null, message: 'File deleted successfully' };
  });

  // POST /api/file/download_url
  fastify.post('/download_url', async (request, reply) => {
    const email = request.headers['email'] || request.headers['user-email'] || 'empty';
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, filePath } = request.body as any;
    if (!projectId || !filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });
    const project = await Project.findOne({ where: { id: projectId, email } });
    if (!project) return reply.code(404).send({ code: 404, data: null, message: 'Project not found' });
    if (!project.path) return reply.code(400).send({ code: 400, data: null, message: 'Project has no local storage path configured' });
    const root = getProjectRoot(project);
    const resolvedPath = resolveProjectPath(root, filePath);
    await fs.access(resolvedPath);
    return { code: 0, data: { url: `file://${resolvedPath}` }, message: '' };
  });

  // POST /api/file/exists
  fastify.post('/exists', async (request, reply) => {
    const email = request.headers['email'] || request.headers['user-email'] || 'empty';
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, filePath } = request.body as any;
    if (!projectId || !filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });
    const project = await Project.findOne({ where: { id: projectId, email } });
    if (!project) return reply.code(404).send({ code: 404, data: null, message: 'Project not found' });
    if (!project.path) return reply.code(400).send({ code: 400, data: null, message: 'Project has no local storage path configured' });
    const root = getProjectRoot(project);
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
    const email = request.headers['email'] || request.headers['user-email'] || 'empty';
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, dirPath = '/', recursive = false } = request.body as any;
    if (!projectId) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });
    const project = await Project.findOne({ where: { id: projectId, email } });
    if (!project) return reply.code(404).send({ code: 404, data: null, message: 'Project not found' });
    if (!project.path) return reply.code(400).send({ code: 400, data: null, message: 'Project has no local storage path configured' });
    const root = getProjectRoot(project);
    const resolvedPath = resolveProjectPath(root, dirPath);
    const stat = await fs.stat(resolvedPath);
    if (!stat.isDirectory()) return reply.code(400).send({ code: 400, data: null, message: 'Path is not a directory' });
    let entries: FileEntry[];
    if (recursive) {
      entries = await readDirRecursive(resolvedPath, root);
    } else {
      const items = await fs.readdir(resolvedPath, { withFileTypes: true });
      entries = items.map((item) => {
        const fullPath = path.join(resolvedPath, item.name);
        const relativePath = '/' + path.relative(root, fullPath);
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
    const email = request.headers['email'] || request.headers['user-email'] || 'empty';
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, dirPath } = request.body as any;
    if (!projectId || !dirPath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or dirPath' });
    const project = await Project.findOne({ where: { id: projectId, email } });
    if (!project) return reply.code(404).send({ code: 404, data: null, message: 'Project not found' });
    if (!project.path) return reply.code(400).send({ code: 400, data: null, message: 'Project has no local storage path configured' });
    const root = getProjectRoot(project);
    const resolvedPath = resolveProjectPath(root, dirPath);
    await fs.mkdir(resolvedPath, { recursive: true });
    return { code: 0, data: null, message: 'Directory created successfully' };
  });

  // POST /api/file/rmdir
  fastify.post('/rmdir', async (request, reply) => {
    const email = request.headers['email'] || request.headers['user-email'] || 'empty';
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, dirPath, recursive = false } = request.body as any;
    if (!projectId || !dirPath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or dirPath' });
    const project = await Project.findOne({ where: { id: projectId, email } });
    if (!project) return reply.code(404).send({ code: 404, data: null, message: 'Project not found' });
    if (!project.path) return reply.code(400).send({ code: 400, data: null, message: 'Project has no local storage path configured' });
    const root = getProjectRoot(project);
    const resolvedPath = resolveProjectPath(root, dirPath);
    const safePath = validateRealPathWithinProject(root, resolvedPath);
    assertNotProjectRoot(root, safePath);
    await fs.rm(safePath, { recursive, force: true });
    return { code: 0, data: null, message: 'Directory removed successfully' };
  });

  // POST /api/file/stat
  fastify.post('/stat', async (request, reply) => {
    const email = request.headers['email'] || request.headers['user-email'] || 'empty';
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, filePath } = request.body as any;
    if (!projectId || !filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });
    const project = await Project.findOne({ where: { id: projectId, email } });
    if (!project) return reply.code(404).send({ code: 404, data: null, message: 'Project not found' });
    if (!project.path) return reply.code(400).send({ code: 400, data: null, message: 'Project has no local storage path configured' });
    const root = getProjectRoot(project);
    const resolvedPath = resolveProjectPath(root, filePath);
    const stat = await fs.stat(resolvedPath);
    const relativePath = '/' + path.relative(root, resolvedPath);
    return {
      code: 0,
      data: {
        name: path.basename(resolvedPath),
        path: relativePath,
        size: stat.size,
        lastModified: stat.mtimeMs,
        isDirectory: stat.isDirectory(),
        mimeType: stat.isDirectory() ? undefined : 'application/octet-stream',
      },
      message: '',
    };
  });

  // POST /api/file/read
  fastify.post('/read', async (request, reply) => {
    const email = request.headers['email'] || request.headers['user-email'] || 'empty';
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, filePath, encoding = 'utf-8' } = request.body as any;
    if (!projectId || !filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });
    const project = await Project.findOne({ where: { id: projectId, email } });
    if (!project) return reply.code(404).send({ code: 404, data: null, message: 'Project not found' });
    if (!project.path) return reply.code(400).send({ code: 400, data: null, message: 'Project has no local storage path configured' });
    const root = getProjectRoot(project);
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

  // POST /api/file/write
  fastify.post('/write', async (request, reply) => {
    const email = request.headers['email'] || request.headers['user-email'] || 'empty';
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, filePath, content, encoding = 'utf-8' } = request.body as any;
    if (!projectId || !filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });
    if (content === undefined || content === null) return reply.code(400).send({ code: 400, data: null, message: 'Missing content' });
    const project = await Project.findOne({ where: { id: projectId, email } });
    if (!project) return reply.code(404).send({ code: 404, data: null, message: 'Project not found' });
    if (!project.path) return reply.code(400).send({ code: 400, data: null, message: 'Project has no local storage path configured' });
    const root = getProjectRoot(project);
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
