import { FastifyInstance } from 'fastify';
import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import os from 'os';

interface FileEntry {
    name: string;
    path: string;
    isDirectory: boolean;
    size?: number;
    lastModified?: number;
}

const SALLY_ROOT = path.join(os.homedir(), '.Sally');

/**
 * Validate that the resolved path is within the .Sally directory.
 * Prevents path traversal attacks.
 */
function validatePathSafe(requestPath: string): string {
    // If already an absolute path within SALLY_ROOT, use it directly
    if (path.isAbsolute(requestPath) && requestPath.startsWith(SALLY_ROOT)) {
        return requestPath;
    }
    const sanitized = requestPath.replace(/^\//, '');
    const resolved = path.resolve(SALLY_ROOT, sanitized);
    if (!resolved.startsWith(SALLY_ROOT)) {
        throw new Error('Path traversal detected');
    }
    return resolved;
}

/**
 * Convert an absolute filesystem path to a relative path WITHOUT a leading "/"
 * (e.g., "/Users/xxx/.Sally/skills/a.md" → "skills/a.md").
 * Paths returned to the frontend are workspace-relative so they can be passed
 * back and resolved by the agent-loop file tools (project dir first, then the
 * ~/.Sally workspace root).
 */
function toRelativePath(absolutePath: string): string {
    // Always use forward slashes so paths are consistent across platforms.
    // path.relative() returns backslashes on Windows, which the frontend would
    // fail to recognize as already scope-prefixed (causing double prefixes like
    // "skills/skills\dir" and empty listings).
    return path.relative(SALLY_ROOT, absolutePath).split(path.sep).join('/');
}

async function readDirRecursive(dir: string): Promise<FileEntry[]> {
    const entries: FileEntry[] = [];
    const items = await fs.readdir(dir, { withFileTypes: true });
    for (const item of items) {
        const fullPath = path.join(dir, item.name);
        const relativePath = toRelativePath(fullPath);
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
            const subEntries = await readDirRecursive(fullPath);
            entries.push(...subEntries);
        }
    }
    return entries;
}

export async function sallyFileRoutes(fastify: FastifyInstance) {
    // POST /api/sally-file/list — list directory contents
    fastify.post('/list', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

        const { dirPath = '/', recursive = false } = request.body as any;
        const resolvedPath = validatePathSafe(dirPath);

        // Ensure the directory exists before listing (auto-create if needed)
        await fs.mkdir(resolvedPath, { recursive: true }).catch(() => {});

        const stat = await fs.stat(resolvedPath);
        if (!stat.isDirectory()) {
            return reply.code(400).send({ code: 400, data: null, message: 'Path is not a directory' });
        }

        let entries: FileEntry[];
        if (recursive) {
            entries = await readDirRecursive(resolvedPath);
        } else {
            const items = await fs.readdir(resolvedPath, { withFileTypes: true });
            entries = items.map((item) => {
                const fullPath = path.join(resolvedPath, item.name);
                const relativePath = toRelativePath(fullPath);
                // Always return paths relative to SALLY_ROOT WITHOUT a leading "/"
                // (e.g. "skills/a.md") so the frontend can pass them back consistently.
                // Leading-"/" paths would be treated as absolute filesystem paths.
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

    // POST /api/sally-file/read — read file content
    fastify.post('/read', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

        const { filePath, encoding = 'utf-8' } = request.body as any;
        if (!filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing filePath' });

        const resolvedPath = validatePathSafe(filePath);

        if (encoding === 'base64') {
            const buffer = await fs.readFile(resolvedPath);
            const content = buffer.toString('base64');
            return { code: 0, data: { content, encoding: 'base64', size: buffer.length }, message: '' };
        } else {
            const content = await fs.readFile(resolvedPath, 'utf-8');
            return { code: 0, data: { content, encoding: 'utf-8', size: Buffer.byteLength(content, 'utf-8') }, message: '' };
        }
    });

    // POST /api/sally-file/write — write file content
    fastify.post('/write', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

        const { filePath, content, encoding = 'utf-8' } = request.body as any;
        if (!filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing filePath' });
        if (content === undefined || content === null) return reply.code(400).send({ code: 400, data: null, message: 'Missing content' });

        const resolvedPath = validatePathSafe(filePath);
        await fs.mkdir(path.dirname(resolvedPath), { recursive: true });

        if (encoding === 'base64') {
            const buffer = Buffer.from(content, 'base64');
            await fs.writeFile(resolvedPath, new Uint8Array(buffer));
        } else {
            await fs.writeFile(resolvedPath, content, 'utf-8');
        }

        return { code: 0, data: null, message: 'File written successfully' };
    });

    // POST /api/sally-file/delete — delete a file or directory
    fastify.post('/delete', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

        const { filePath } = request.body as any;
        if (!filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing filePath' });

        const resolvedPath = validatePathSafe(filePath);
        const stat = await fs.stat(resolvedPath);
        if (stat.isDirectory()) {
            await fs.rm(resolvedPath, { recursive: true, force: true });
        } else {
            await fs.unlink(resolvedPath);
        }
        return { code: 0, data: null, message: 'Deleted successfully' };
    });

    // POST /api/sally-file/mkdir — create a directory
    fastify.post('/mkdir', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

        const { dirPath } = request.body as any;
        if (!dirPath) return reply.code(400).send({ code: 400, data: null, message: 'Missing dirPath' });

        const resolvedPath = validatePathSafe(dirPath);
        await fs.mkdir(resolvedPath, { recursive: true });
        return { code: 0, data: null, message: 'Directory created successfully' };
    });

    // POST /api/sally-file/exists — check if file/directory exists
    fastify.post('/exists', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

        const { filePath } = request.body as any;
        if (!filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing filePath' });

        const resolvedPath = validatePathSafe(filePath);
        try {
            await fs.access(resolvedPath);
            return { code: 0, data: { exists: true }, message: '' };
        } catch {
            return { code: 0, data: { exists: false }, message: '' };
        }
    });
}