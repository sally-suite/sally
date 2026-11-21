/**
 * routes/wiki.ts — Wiki API 路由
 *
 * 所有 Wiki 操作的前端入口，负责：
 * - 解析 project 获取项目根目录
 * - 创建 WikiManager 实例
 * - ingest 操作通过任务队列异步执行，前端通过 GET /job/:jobId 轮询状态
 */

import { FastifyInstance } from 'fastify';
import Project from '../models/projects';
import { WikiManager, IngestProgressEvent } from '../services/wiki/wiki-manager';
import { resolveProjectPath } from '../utils/file-utils';
import { resolveDefaultProjectRoot } from '../utils/default-project-config';
import { wikiJobQueue } from '../services/wiki/job-queue';
import { getModelConfig } from '../service/model';
import { getEnterpriseSession } from '../service/enterprise-auth';
import path from 'path';
import os from 'os';
import fs from 'fs/promises';
import crypto from 'crypto';

const DEFAULT_PROJECT_ID = 0;
const DEFAULT_PROJECT_ROOT = path.join(os.homedir(), '.Sally', 'data');

/**
 * 解析项目根目录（与 file.ts 中的逻辑保持一致）
 */
async function resolveProjectRoot(projectId: number, email: string): Promise<string> {
    if (projectId === DEFAULT_PROJECT_ID) {
        // Read from config file, falls back to ~/.Sally/data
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

/**
 * 将 filePaths 中的绝对路径转为相对于 root 的相对路径（以 / 开头）。
 * 已经是相对路径的保持不变。
 */
function normalizeFilePaths(filePaths: string[], root: string): string[] {
    return filePaths.map((fp: string) => {
        if (path.isAbsolute(fp)) {
            try {
                const resolved = resolveProjectPath(root, fp);
                return '/' + path.relative(root, resolved);
            } catch {
                return fp;
            }
        }
        return fp;
    });
}

/**
 * 来源校验：本机只执行本地项目。客户端显式标记 remote/sourceId 的请求
 * 必须打到对应企业服务器执行，绝不落到本机同 id 项目（多 source 下
 * projectId 会重复）。
 */
async function assertLocalProjectRequest(request: any, reply: any): Promise<void> {
    const body: any = request.body || {};
    if (body.sourceId || body.backend === 'remote') {
        await reply.code(400).send({
            code: 400,
            data: null,
            message: 'Remote project must be requested on its own server',
        });
    }
}

/**
 * 模型校验：在创建 job / 执行同步 LLM 调用前确认 provider/model 在本机
 * 可执行。本机未配置时，若已登录企业服务器则允许（llm-client 会转发到
 * 企业 chat_proxy）并返回 warning；否则快速失败，避免 job 跑到一半失败。
 */
async function validateModelForExecution(
    provider?: string,
    model?: string,
): Promise<{ ok: boolean; message?: string; warning?: string }> {
    if (!provider || !model) return { ok: true };
    if (provider === 'sally') return { ok: true }; // 走在线代理，无需本地配置

    try {
        const config = await getModelConfig(provider, model);
        if (config?.apiKey) return { ok: true };
    } catch (err: any) {
        console.warn(`[wiki:route] getModelConfig failed for ${provider}/${model}: ${err?.message}`);
    }

    try {
        const session = await getEnterpriseSession();
        if (session?.url && session?.token) {
            return {
                ok: true,
                warning: `Model ${provider}/${model} is not configured locally — it will run on the enterprise server`,
            };
        }
    } catch (err: any) {
        console.warn(`[wiki:route] getEnterpriseSession failed: ${err?.message}`);
    }

    return {
        ok: false,
        message: `No local model configuration for ${provider}/${model}. `
            + 'Add the model in local settings or sign in to the remote enterprise server.',
    };
}

/**
 * 在后台运行 ingest，将进度更新写入 wikiJobQueue。
 */
async function runIngestInBackground(
    jobId: string,
    root: string,
    normalizedFilePaths: string[],
    provider: string,
    model: string,
    ingestAll: boolean,
) {
    console.log(`[wiki:bg] runIngestInBackground start jobId=${jobId} ingestAll=${ingestAll} fileCount=${normalizedFilePaths.length}`);
    wikiJobQueue.updateStatus(jobId, { status: 'running', progress: 'Starting...' });

    try {
        const manager = new WikiManager(root);
        if (!manager.isInitialized()) {
            console.log(`[wiki:bg] Job ${jobId}: initializing wiki`);
            manager.init();
        }

        const shouldContinue = () => !wikiJobQueue.isCancelled(jobId);

        const generator = ingestAll
            ? manager.ingestAll(provider, model, shouldContinue)
            : manager.ingest(normalizedFilePaths, provider, model, shouldContinue);

        for await (const event of generator) {
            // Always report progress first so the frontend stays informed
            wikiJobQueue.updateStatus(jobId, {
                status: 'running',
                progress: event.message,
                progressNum: event.progress,
                newPages: event.newPages,
                updatedPages: event.updatedPages,
            });

            if (event.phase === 'complete' && (event.newPages?.length || event.updatedPages?.length)) {
                console.log(`[wiki:bg] Job ${jobId}: file done — new=${event.newPages?.length || 0} updated=${event.updatedPages?.length || 0}`);
            }

            // After processing the current event, check if we should stop
            if (!shouldContinue()) {
                console.log(`[wiki:bg] Job ${jobId}: cancelled by user — finishing current task`);
                wikiJobQueue.updateStatus(jobId, {
                    status: 'running',
                    progress: 'Cancelling — finishing current file...',
                });
                break;
            }
        }

        if (wikiJobQueue.isCancelled(jobId)) {
            console.log(`[wiki:bg] Job ${jobId}: finished with status=cancelled`);
            wikiJobQueue.updateStatus(jobId, { status: 'cancelled', progress: 'Cancelled' });
        } else {
            console.log(`[wiki:bg] Job ${jobId}: finished with status=completed`);
            wikiJobQueue.updateStatus(jobId, { status: 'completed', progress: 'All done' });
        }
    } catch (error: any) {
        console.log(`[wiki:bg] Job ${jobId}: ERROR — ${error.message}`);
        wikiJobQueue.updateStatus(jobId, {
            status: 'failed',
            progress: `Failed: ${error.message}`,
            error: error.message,
        });
    }
}

export async function wikiRoutes(fastify: FastifyInstance) {
    // 来源校验：所有 wiki 路由拒绝显式标记为 remote / 带来源 sourceId 的
    // 请求（这些请求应由对应企业服务器执行）。
    fastify.addHook('preHandler', async (request, reply) => {
        await assertLocalProjectRequest(request, reply);
    });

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
        if (!email) {
            return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
        }

        const { projectId, filePaths, provider, model } = request.body as any;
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

        // 模型校验：创建 job 前快速失败，避免半成品
        const modelCheck = await validateModelForExecution(provider, model);
        if (!modelCheck.ok) {
            return reply.code(400).send({ code: 400, data: null, message: modelCheck.message });
        }

        const jobId = crypto.randomUUID();
        wikiJobQueue.create(jobId, email);

        console.log(`[wiki:route] POST /ingest → jobId=${jobId} fileCount=${filePaths?.length || 0}`);

        const normalizedFilePaths = normalizeFilePaths(filePaths, root);

        // Start ingest in background
        setImmediate(() => {
            console.log(`[wiki:route] Starting background ingest for job: ${jobId}`);
            runIngestInBackground(jobId, root, normalizedFilePaths, provider, model, false);
        });

        // Return immediately with jobId
        return { code: 0, data: { jobId, warning: modelCheck.warning }, message: 'Ingest started' };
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

        // 模型校验：创建 job 前快速失败，避免半成品
        const modelCheck = await validateModelForExecution(provider, model);
        if (!modelCheck.ok) {
            return reply.code(400).send({ code: 400, data: null, message: modelCheck.message });
        }

        const jobId = crypto.randomUUID();
        wikiJobQueue.create(jobId, email);

        console.log(`[wiki:route] POST /ingest-all → jobId=${jobId}`);

        // Start ingest-all in background
        setImmediate(() => {
            console.log(`[wiki:route] Starting background ingest-all for job: ${jobId}`);
            runIngestInBackground(jobId, root, [], provider, model, true);
        });

        return { code: 0, data: { jobId, warning: modelCheck.warning }, message: 'Ingest-all started' };
    });

    // ─── GET /api/wiki/job/:jobId ─────────────────────────────────
    fastify.get('/job/:jobId', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

        const { jobId } = request.params as any;
        if (!jobId) {
            return reply.code(400).send({ code: 400, data: null, message: 'Missing jobId' });
        }

        console.log(`[wiki:route] GET /job/${jobId} (poll)`);
        const status = wikiJobQueue.getStatus(jobId, email);
        if (!status) {
            // 不区分「不存在」与「无权访问」，避免泄露任务存在性
            console.log(`[wiki:route] GET /job/${jobId} → 404 not found`);
            return reply.code(404).send({ code: 404, data: null, message: 'Job not found' });
        }

        return { code: 0, data: status, message: '' };
    });

    // ─── POST /api/wiki/cancel ───────────────────────────────────
    fastify.post('/cancel', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

        const { jobId } = request.body as any;
        if (!jobId) {
            return reply.code(400).send({ code: 400, data: null, message: 'Missing jobId' });
        }

        console.log(`[wiki:route] POST /cancel → jobId=${jobId}`);
        wikiJobQueue.cancel(jobId, email);
        // 无论 job 是否存在/归属，都返回相同结果，避免泄露任务存在性
        return { code: 0, data: { cancelled: true }, message: 'Job cancelled' };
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

        // 模型校验：同步接口提前快速失败
        const modelCheck = await validateModelForExecution(provider, model);
        if (!modelCheck.ok) {
            return reply.code(400).send({ code: 400, data: null, message: modelCheck.message });
        }

        try {
            const root = await resolveProjectRoot(Number(projectId), email);
            const manager = new WikiManager(root);
            const report = await manager.lint(provider, model);
            return { code: 0, data: report, message: modelCheck.warning || '' };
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

        // 模型校验：同步接口提前快速失败
        const modelCheck = await validateModelForExecution(provider, model);
        if (!modelCheck.ok) {
            return reply.code(400).send({ code: 400, data: null, message: modelCheck.message });
        }

        try {
            const root = await resolveProjectRoot(Number(projectId), email);
            const manager = new WikiManager(root);
            const result = await manager.synthesis(topic, provider, model);
            return { code: 0, data: result, message: modelCheck.warning || 'Synthesis completed' };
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

    // ─── POST /api/wiki/graph ───────────────────────────────────
    fastify.post('/graph', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

        const { projectId } = request.body as any;
        if (projectId === undefined || projectId === null || projectId === '') {
            return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });
        }

        try {
            const root = await resolveProjectRoot(Number(projectId), email);
            const manager = new WikiManager(root);
            const result = manager.isInitialized() ? manager.getGraph() : { nodes: [], edges: [] };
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