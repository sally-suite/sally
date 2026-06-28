/**
 * routes/wiki.ts — Wiki API 路由
 *
 * 所有 Wiki 操作的前端入口，负责：
 * - 解析 project 获取项目根目录
 * - 创建 WikiManager 实例
 * - 将结果返回给前端（ingest 通过 SSE 推送进度）
 */

import { FastifyInstance } from 'fastify';
import Project from '../models/projects';
import { WikiManager, IngestProgressEvent } from '../services/wiki/wiki-manager';
import { resolveProjectPath } from '../utils/file-utils';
import path from 'path';
import os from 'os';
import fs from 'fs/promises';

const DEFAULT_PROJECT_ID = 0;
const DEFAULT_PROJECT_ROOT = path.join(os.homedir(), '.Sally', 'data');

/**
 * 解析项目根目录（与 file.ts 中的逻辑保持一致）
 */
async function resolveProjectRoot(projectId: number, email: string): Promise<string> {
    if (projectId === DEFAULT_PROJECT_ID) {
        await fs.mkdir(DEFAULT_PROJECT_ROOT, { recursive: true });
        return DEFAULT_PROJECT_ROOT;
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

/**
 * Helper: Send SSE event
 */
function sendSse(raw: any, type: string, data: any) {
    raw.write(`event: ${type}\n`);
    raw.write(`data: ${JSON.stringify(data)}\n\n`);
}

/**
 * 将 filePaths 中的绝对路径转为相对于 root 的相对路径（以 / 开头）。
 * 已经是相对路径的保持不变。
 *
 * 使用 file-utils 中的 resolveProjectPath 来准确区分：
 *   - 真实的绝对路径（以项目根目录开头） → 计算相对路径
 *   - 项目相对路径（以 / 开头约定） → 原样返回
 */
function normalizeFilePaths(filePaths: string[], root: string): string[] {
    return filePaths.map((fp: string) => {
        if (path.isAbsolute(fp)) {
            try {
                // resolveProjectPath 能准确判断 fp 是真实绝对路径还是项目相对路径
                const resolved = resolveProjectPath(root, fp);
                return '/' + path.relative(root, resolved);
            } catch {
                // resolveProjectPath 抛错（如路径越界），保持原值
                return fp;
            }
        }
        return fp;
    });
}

export async function wikiRoutes(fastify: FastifyInstance) {
    // ─── POST /api/wiki/init ────────────────────────────────────
    fastify.post('/init', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

        const { projectId } = request.body as any;
        if (projectId === undefined || projectId === null || projectId === '') {
            return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });
        }

        try {
            const root = await resolveProjectRoot(Number(projectId), email);
            const manager = new WikiManager(root);
            manager.init();
            return { code: 0, data: { initialized: true }, message: 'Wiki initialized' };
        } catch (err: any) {
            return reply.code(err.statusCode || 500).send({
                code: err.statusCode || 500,
                data: null,
                message: err.message,
            });
        }
    });

    // ─── POST /api/wiki/ingest ──────────────────────────────────
    fastify.post('/ingest', async (request, reply) => {
        const email = request.userEmail;
        console.log('[Wiki Ingest] === Request received ===', { email });
        if (!email) {
            console.log('[Wiki Ingest] Unauthorized - no email');
            return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
        }

        const { projectId, filePaths, provider, model } = request.body as any;
        console.log('[Wiki Ingest] Body params:', { projectId, filePaths, provider, model });

        if (projectId === undefined || projectId === null || projectId === '') {
            console.log('[Wiki Ingest] Missing projectId');
            return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });
        }

        let root: string;
        try {
            root = await resolveProjectRoot(Number(projectId), email);
            console.log('[Wiki Ingest] Resolved root:', root);
        } catch (err: any) {
            console.log('[Wiki Ingest] Resolve root error:', { message: err.message, statusCode: err.statusCode });
            return reply.code(err.statusCode || 500).send({
                code: err.statusCode || 500,
                data: null,
                message: err.message,
            });
        }

        // SSE response
        reply.raw.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
        });
        reply.raw.flushHeaders?.();
        console.log('[Wiki Ingest] SSE headers sent');

        let closed = false;
        const close = () => { closed = true; };

        request.raw.on('close', close);

        // 归一化 filePaths：将绝对路径转为相对于 root 的路径
        const normalizedFilePaths = normalizeFilePaths(filePaths, root);
        console.log('[Wiki Ingest] Normalized filePaths:', normalizedFilePaths);

        try {
            const manager = new WikiManager(root);
            // 确保已初始化
            if (!manager.isInitialized()) {
                console.log('[Wiki Ingest] Wiki not initialized, initializing...');
                manager.init();
                console.log('[Wiki Ingest] Wiki initialized');
            } else {
                console.log('[Wiki Ingest] Wiki already initialized');
            }

            console.log('[Wiki Ingest] Starting ingest loop...', { filePaths: normalizedFilePaths, provider, model });
            for await (const event of manager.ingest(normalizedFilePaths, provider, model)) {
                console.log('[Wiki Ingest] Event:', { phase: event.phase, event });
                if (closed) break;
                sendSse(reply.raw, event.phase, event);
            }
            console.log('[Wiki Ingest] Ingest loop finished');
            if (!closed) {
                console.log('[Wiki Ingest] Sending finish event');
                sendSse(reply.raw, 'finish', { message: 'All done' });
                reply.raw.end();
            } else {
                console.log('[Wiki Ingest] Connection closed before finish');
            }
        } catch (error: any) {
            console.log('[Wiki Ingest] Error caught:', { message: error.message, stack: error.stack });
            if (!closed) {
                console.log('[Wiki Ingest] Sending error event');
                sendSse(reply.raw, 'error', { message: error.message });
                reply.raw.end();
            }
        }

        return reply.hijack();
    });

    // ─── POST /api/wiki/ingest-all ───────────────────────────────
    fastify.post('/ingest-all', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

        const { projectId, provider, model } = request.body as any;
        if (projectId === undefined || projectId === null || projectId === '') {
            return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });
        }

        let root: string;
        try {
            root = await resolveProjectRoot(Number(projectId), email);
        } catch (err: any) {
            return reply.code(err.statusCode || 500).send({
                code: err.statusCode || 500,
                data: null,
                message: err.message,
            });
        }

        // SSE response
        reply.raw.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
        });
        reply.raw.flushHeaders?.();

        let closed = false;
        const close = () => { closed = true; };

        request.raw.on('close', close);

        try {
            const manager = new WikiManager(root);
            if (!manager.isInitialized()) {
                manager.init();
            }

            for await (const event of manager.ingestAll(provider, model)) {
                if (closed) break;
                sendSse(reply.raw, event.phase, event);
            }
            if (!closed) {
                sendSse(reply.raw, 'finish', { message: 'All done' });
                reply.raw.end();
            }
        } catch (error: any) {
            if (!closed) {
                sendSse(reply.raw, 'error', { message: error.message });
                reply.raw.end();
            }
        }

        return reply.hijack();
    });

    // ─── POST /api/wiki/remove ──────────────────────────────────
    fastify.post('/remove', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

        const { projectId, filePaths, provider, model } = request.body as any;
        if ((projectId === undefined || projectId === null || projectId === '') || !filePaths || !Array.isArray(filePaths)) {
            return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePaths' });
        }

        try {
            const root = await resolveProjectRoot(Number(projectId), email);
            // 归一化 filePaths：将绝对路径转为相对于 root 的路径
            const normalizedFilePaths = normalizeFilePaths(filePaths, root);
            const manager = new WikiManager(root);
            const result = await manager.remove(normalizedFilePaths, provider, model);
            return { code: 0, data: result, message: 'Removed successfully' };
        } catch (err: any) {
            return reply.code(err.statusCode || 500).send({
                code: err.statusCode || 500,
                data: null,
                message: err.message,
            });
        }
    });

    // ─── POST /api/wiki/read ────────────────────────────────────
    fastify.post('/read', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

        const { projectId, pagePath } = request.body as any;
        if ((projectId === undefined || projectId === null || projectId === '') || !pagePath) {
            return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or pagePath' });
        }

        try {
            const root = await resolveProjectRoot(Number(projectId), email);
            const manager = new WikiManager(root);
            const content = manager.readPage(pagePath);
            return { code: 0, data: { content, pagePath }, message: '' };
        } catch (err: any) {
            return reply.code(err.statusCode || 500).send({
                code: err.statusCode || 500,
                data: null,
                message: err.message,
            });
        }
    });

    // ─── POST /api/wiki/list ────────────────────────────────────
    fastify.post('/list', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

        const { projectId } = request.body as any;
        if (projectId === undefined || projectId === null || projectId === '') {
            return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });
        }

        try {
            const root = await resolveProjectRoot(Number(projectId), email);
            const manager = new WikiManager(root);

            const isInit = manager.isInitialized();
            if (!isInit) {
                return {
                    code: 0,
                    data: {
                        initialized: false,
                        index: [],
                        entities: [],
                        concepts: [],
                        synthesis: [],
                        stats: { totalPages: 0, lastUpdate: 'never', pendingFiles: 0 },
                    },
                    message: 'Wiki not initialized',
                };
            }

            const list = manager.list();
            return { code: 0, data: { initialized: true, ...list }, message: '' };
        } catch (err: any) {
            return reply.code(err.statusCode || 500).send({
                code: err.statusCode || 500,
                data: null,
                message: err.message,
            });
        }
    });

    // ─── POST /api/wiki/lint ────────────────────────────────────
    fastify.post('/lint', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

        const { projectId, provider, model } = request.body as any;
        if (projectId === undefined || projectId === null || projectId === '') {
            return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });
        }

        try {
            const root = await resolveProjectRoot(Number(projectId), email);
            const manager = new WikiManager(root);
            const report = await manager.lint(provider, model);
            return { code: 0, data: report, message: '' };
        } catch (err: any) {
            return reply.code(err.statusCode || 500).send({
                code: err.statusCode || 500,
                data: null,
                message: err.message,
            });
        }
    });

    // ─── POST /api/wiki/synthesis ───────────────────────────────
    fastify.post('/synthesis', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

        const { projectId, topic, provider, model } = request.body as any;
        if ((projectId === undefined || projectId === null || projectId === '') || !topic) {
            return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or topic' });
        }

        try {
            const root = await resolveProjectRoot(Number(projectId), email);
            const manager = new WikiManager(root);
            const result = await manager.synthesis(topic, provider, model);
            return { code: 0, data: result, message: 'Synthesis completed' };
        } catch (err: any) {
            return reply.code(err.statusCode || 500).send({
                code: err.statusCode || 500,
                data: null,
                message: err.message,
            });
        }
    });

    // ─── POST /api/wiki/export ──────────────────────────────────
    fastify.post('/export', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

        const { projectId } = request.body as any;
        if (projectId === undefined || projectId === null || projectId === '') {
            return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });
        }

        try {
            const root = await resolveProjectRoot(Number(projectId), email);
            const manager = new WikiManager(root);
            const content = manager.exportAll();
            return { code: 0, data: { content }, message: '' };
        } catch (err: any) {
            return reply.code(err.statusCode || 500).send({
                code: err.statusCode || 500,
                data: null,
                message: err.message,
            });
        }
    });

    // ─── POST /api/wiki/search ──────────────────────────────────
    fastify.post('/search', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

        const { projectId, query, topK } = request.body as any;
        if ((projectId === undefined || projectId === null || projectId === '') || !query) {
            return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or query' });
        }

        try {
            const root = await resolveProjectRoot(Number(projectId), email);
            const manager = new WikiManager(root);
            const results = manager.search(query, topK || 6);
            return { code: 0, data: { results, query }, message: '' };
        } catch (err: any) {
            return reply.code(err.statusCode || 500).send({
                code: err.statusCode || 500,
                data: null,
                message: err.message,
            });
        }
    });

    // ─── POST /api/wiki/related ─────────────────────────────────
    fastify.post('/related', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

        const { projectId, pagePath, depth } = request.body as any;
        if ((projectId === undefined || projectId === null || projectId === '') || !pagePath) {
            return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or pagePath' });
        }

        try {
            const root = await resolveProjectRoot(Number(projectId), email);
            const manager = new WikiManager(root);
            const result = manager.getRelated(pagePath, depth || 1);
            return { code: 0, data: result, message: '' };
        } catch (err: any) {
            return reply.code(err.statusCode || 500).send({
                code: err.statusCode || 500,
                data: null,
                message: err.message,
            });
        }
    });

    // ─── POST /api/wiki/resolve-link ────────────────────────────
    fastify.post('/resolve-link', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

        const { projectId, pageName } = request.body as any;
        if ((projectId === undefined || projectId === null || projectId === '') || !pageName) {
            return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or pageName' });
        }

        try {
            const root = await resolveProjectRoot(Number(projectId), email);
            const manager = new WikiManager(root);
            const resolved = manager.resolveWikiLink(pageName);
            return { code: 0, data: { path: resolved }, message: '' };
        } catch (err: any) {
            return reply.code(err.statusCode || 500).send({
                code: err.statusCode || 500,
                data: null,
                message: err.message,
            });
        }
    });

    // ─── POST /api/wiki/processed-files ──────────────────────────
    fastify.post('/processed-files', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

        const { projectId } = request.body as any;
        if (projectId === undefined || projectId === null || projectId === '') {
            return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });
        }

        try {
            const root = await resolveProjectRoot(Number(projectId), email);
            const manager = new WikiManager(root);
            const files = manager.isInitialized() ? manager.getProcessedFiles() : [];
            return { code: 0, data: { files }, message: '' };
        } catch (err: any) {
            return reply.code(err.statusCode || 500).send({
                code: err.statusCode || 500,
                data: null,
                message: err.message,
            });
        }
    });

    // ─── POST /api/wiki/add-note ────────────────────────────────
    fastify.post('/add-note', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

        const { projectId, pagePath, note, source } = request.body as any;
        if ((projectId === undefined || projectId === null || projectId === '') || !pagePath || !note) {
            return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId, pagePath, or note' });
        }

        try {
            const root = await resolveProjectRoot(Number(projectId), email);
            const manager = new WikiManager(root);
            const result = manager.addNote(pagePath, note, source || '');
            return { code: 0, data: result, message: 'Note added' };
        } catch (err: any) {
            return reply.code(err.statusCode || 500).send({
                code: err.statusCode || 500,
                data: null,
                message: err.message,
            });
        }
    });
}