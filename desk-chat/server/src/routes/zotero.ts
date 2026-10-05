/**
 * routes/zotero.ts — Zotero API 路由（server 代理，规避 CORS）
 *
 * - GET  /config       读取连接配置 + 当前项目关联
 * - POST /config       保存账号级连接配置（API Key 只需配置一次）
 * - POST /link         保存项目级关联（库 + 分类）
 * - POST /ping         测试连接
 * - POST /groups       列出可用的群组库（远端模式）
 * - POST /collections  列出分类（可指定 library scope）
 * - POST /items        文献列表（支持搜索/分页/分类过滤）
 * - POST /item         文献详情 + 附件列表
 * - POST /download     下载附件到项目 references/ 目录，返回相对路径
 */

import { FastifyInstance } from 'fastify';
import axios from 'axios';
import path from 'path';
import fs from 'fs/promises';
import Project from '../models/projects';
import { ZoteroAccountConfig, ZoteroProjectLink } from '../models/zotero';
import { resolveProjectPath } from '../utils/file-utils';
import { resolveDefaultProjectRoot } from '../utils/default-project-config';

const ZOTERO_API_BASE = 'https://api.zotero.org';
const ZOTERO_API_VERSION = '3';
const REFERENCES_DIR = 'references';

interface ZoteroConfigRow {
    mode: 'local' | 'remote';
    url: string;
    user_id?: string;
    api_key?: string;
}

interface ZoteroLinkRow {
    library_scope: string; // 'my' | 'group:<id>'
    collection_key?: string | null;
}

/** 解析项目根目录（与 wiki.ts 一致） */
async function resolveProjectRoot(projectId: number, email: string): Promise<string> {
    if (projectId === 0) {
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

/** 根据配置和 library scope 构造 Zotero API 基地址 */
function buildLibraryBase(config: ZoteroConfigRow, libraryScope: string): string {
    if (libraryScope.startsWith('group:')) {
        const gid = libraryScope.slice(6);
        if (config.mode === 'remote') {
            return `${ZOTERO_API_BASE}/groups/${gid}`;
        }
        return `${trimUrl(config.url)}/groups/${gid}`;
    }
    if (config.mode === 'remote') {
        return `${ZOTERO_API_BASE}/users/${config.user_id}`;
    }
    return `${trimUrl(config.url)}/users/0`;
}

function trimUrl(url: string): string {
    return (url || '').replace(/\/+$/, '');
}

/**
 * 文本类附件（HTML 快照等）编码归一化：统一转成 UTF-8。
 *
 * Zotero 的网页快照常来自 GBK/GB2312/Big5 等编码的页面，文件本身不是 UTF-8；
 * 而下游（VSCode、内置 HTML 预览的 iframe srcdoc）都按 UTF-8 解码，
 * 且 srcdoc 场景下文件内的 <meta charset=gbk> 声明已失效，导致中文乱码。
 * 这里根据 Content-Type / HTML meta 嗅探真实编码，转码为 UTF-8 后再落盘。
 */
function normalizeTextToUtf8(data: Buffer, contentType?: unknown): Buffer {
    if (!data || data.length === 0) return data;
    const headLatin1 = data.subarray(0, 4096).toString('latin1');
    // 内容疑似文本（HTML/XML/JSON 等）才做转码
    const contentTypeStr = contentType == null ? '' : String(contentType);
    const looksText =
        /text\/|application\/(xhtml|xml|json|javascript|rss)/i.test(contentTypeStr) ||
        /^\s*(<\?xml|<!doctype\s+html|<html[\s>])/i.test(headLatin1);
    if (!looksText) return data;

    // 1) 优先取 Content-Type 中的 charset，其次嗅探 HTML meta 声明
    let charset = /charset\s*=\s*["']?([\w-]+)/i.exec(contentTypeStr)?.[1]?.toLowerCase() || '';
    if (!charset) {
        charset = /<meta[^>]+charset\s*=\s*["']?\s*([\w-]+)/i.exec(headLatin1)?.[1]?.toLowerCase() || '';
    }
    // BOM / UTF-8 声明无需处理
    if (
        (data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf) ||
        !charset ||
        /^(utf-?8|us-ascii|ascii)$/.test(charset)
    ) {
        return data;
    }
    try {
        const text = new TextDecoder(charset).decode(data);
        // 转码后同步把文档内的编码声明改写为 utf-8，避免下游误判
        const normalized = text.replace(
            /(<meta[^>]+charset\s*=\s*["']?)([\w-]+)/i,
            '$1utf-8',
        );
        return Buffer.from(normalized, 'utf8');
    } catch {
        // 不支持的编码（缺少 ICU 等），保留原始字节
        return data;
    }
}

/** 构造请求头 */
function buildHeaders(config: ZoteroConfigRow): Record<string, string> {
    const headers: Record<string, string> = {
        'Zotero-API-Version': ZOTERO_API_VERSION,
    };
    if (config.mode === 'remote' && config.api_key) {
        headers['Zotero-API-Key'] = config.api_key;
    }
    return headers;
}

/** 精简文献条目 */
function slimItem(raw: any) {
    const d = raw.data || {};
    const creators = (d.creators || []) as any[];
    return {
        key: raw.key || d.key,
        itemType: d.itemType,
        title: d.title || d.shortTitle || '(untitled)',
        creators: creators.slice(0, 6).map((c) => c.name || `${c.firstName || ''} ${c.lastName || ''}`.trim()),
        date: d.date || '',
        abstract: d.abstractNote || '',
        publicationTitle: d.publicationTitle || '',
        doi: d.DOI || d.url || '',
        tags: (d.tags || []).map((t: any) => t.tag),
        numChildren: raw.meta ? raw.meta.numChildren || 0 : 0,
        raw: d,
    };
}

/** 读取账号配置（缺失返回 null） */
async function loadAccountConfig(email: string): Promise<ZoteroConfigRow | null> {
    const row = await ZoteroAccountConfig.findOne({ where: { email } });
    if (!row) return null;
    return {
        mode: row.mode as 'local' | 'remote',
        url: row.url || 'http://localhost:23119/api',
        user_id: row.user_id,
        api_key: row.api_key,
    };
}

async function loadProjectLink(email: string, projectId: number): Promise<ZoteroLinkRow | null> {
    const row = await ZoteroProjectLink.findOne({ where: { email, project_id: projectId } });
    if (!row) return null;
    return { library_scope: row.library_scope || 'my', collection_key: row.collection_key };
}

async function requireConfig(email: string): Promise<ZoteroConfigRow> {
    const config = await loadAccountConfig(email);
    if (!config) {
        const err: any = new Error('Zotero is not configured');
        err.statusCode = 400;
        throw err;
    }
    return config;
}

export async function zoteroRoutes(fastify: FastifyInstance) {
    // ─── GET /api/zotero/config ────────────────────────────────
    fastify.get('/config', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
        const { projectId } = request.query as any;
        try {
            const account = await loadAccountConfig(email);
            const link = projectId !== undefined && projectId !== ''
                ? await loadProjectLink(email, Number(projectId))
                : null;
            // apiKey 脱敏返回（只回是否已设置）
            return {
                code: 0,
                data: {
                    account: account
                        ? { ...account, api_key: account.api_key ? '__SET__' : '' }
                        : null,
                    link,
                },
                message: 'ok',
            };
        } catch (err: any) {
            return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
        }
    });

    // ─── POST /api/zotero/config ───────────────────────────────
    fastify.post('/config', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
        // 兼容前端 snake_case / camelCase 两种字段名
        const body = request.body as any;
        const mode = body.mode;
        const url = body.url;
        const userId = body.userId ?? body.user_id;
        const apiKey = body.apiKey ?? body.api_key;
        if (mode !== 'local' && mode !== 'remote') {
            return reply.code(400).send({ code: 400, data: null, message: 'Invalid mode' });
        }
        if (mode === 'remote' && (!userId || !apiKey)) {
            return reply.code(400).send({ code: 400, data: null, message: 'Remote mode requires userId and apiKey' });
        }
        try {
            const existing = await ZoteroAccountConfig.findOne({ where: { email } });
            const payload: any = {
                mode,
                url: mode === 'local' ? (url || 'http://localhost:23119/api') : (url || ZOTERO_API_BASE),
                user_id: mode === 'remote' ? userId : '',
            };
            // apiKey 为 '__SET__' 或空时保留旧值
            if (apiKey && apiKey !== '__SET__') {
                payload.api_key = apiKey;
            }
            if (existing) {
                await existing.update(payload);
            } else {
                await ZoteroAccountConfig.create({
                    email,
                    ...payload,
                    api_key: apiKey && apiKey !== '__SET__' ? apiKey : '',
                });
            }
            return { code: 0, data: { saved: true }, message: 'ok' };
        } catch (err: any) {
            return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
        }
    });

    // ─── POST /api/zotero/link ─────────────────────────────────
    fastify.post('/link', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
        const { projectId, libraryScope, collectionKey, collectionName } = request.body as any;
        if (projectId === undefined || projectId === null || projectId === '') {
            return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });
        }
        try {
            const existing = await ZoteroProjectLink.findOne({ where: { email, project_id: Number(projectId) } });
            const payload = {
                library_scope: libraryScope || 'my',
                collection_key: collectionKey || null,
                collection_name: collectionName || null,
            };
            if (existing) {
                await existing.update(payload);
            } else {
                await ZoteroProjectLink.create({ email, project_id: Number(projectId), ...payload });
            }
            return { code: 0, data: { saved: true }, message: 'ok' };
        } catch (err: any) {
            return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
        }
    });

    // ─── POST /api/zotero/ping ─────────────────────────────────
    fastify.post('/ping', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
        try {
            const config = await requireConfig(email);
            const base = buildLibraryBase(config, 'my');
            const resp = await axios.get(`${base}/items`, {
                headers: buildHeaders(config),
                params: { limit: 1, itemType: '-attachment' },
                timeout: 8000,
            });
            const total = resp.headers['total-results'];
            return { code: 0, data: { ok: true, totalResults: total ? Number(total) : undefined }, message: 'ok' };
        } catch (err: any) {
            const message = err.response
                ? `Zotero API error ${err.response.status}: ${err.response.statusText || ''}`
                : (err.message || 'Connection failed');
            return reply.code(err.statusCode || 502).send({ code: err.statusCode || 502, data: null, message });
        }
    });

    // ─── POST /api/zotero/groups ───────────────────────────────
    fastify.post('/groups', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
        try {
            const config = await requireConfig(email);
            let groups: any[] = [];
            if (config.mode === 'remote' && config.user_id) {
                const resp = await axios.get(`${ZOTERO_API_BASE}/users/${config.user_id}/groups`, {
                    headers: buildHeaders(config),
                    params: { limit: 100 },
                    timeout: 10000,
                });
                groups = (resp.data || []).map((g: any) => ({
                    id: String(g.id),
                    name: g.data?.name || g.name || String(g.id),
                }));
            } else {
                // 本地模式：尝试读取已同步到本地的群组库
                const resp = await axios.get(`${trimUrl(config.url)}/groups`, {
                    headers: buildHeaders(config),
                    params: { limit: 100 },
                    timeout: 8000,
                });
                groups = (resp.data || []).map((g: any) => ({
                    id: String(g.id || g.key),
                    name: g.data?.name || g.name || String(g.id || g.key),
                }));
            }
            return { code: 0, data: { groups }, message: 'ok' };
        } catch (err: any) {
            return reply.code(err.statusCode || 502).send({ code: err.statusCode || 502, data: null, message: err.message });
        }
    });

    // ─── POST /api/zotero/collections ──────────────────────────
    fastify.post('/collections', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
        const { libraryScope } = request.body as any;
        try {
            const config = await requireConfig(email);
            const base = buildLibraryBase(config, libraryScope || 'my');
            const resp = await axios.get(`${base}/collections`, {
                headers: buildHeaders(config),
                params: { limit: 100 },
                timeout: 10000,
            });
            const collections = (resp.data || []).map((c: any) => ({
                key: c.key,
                name: c.data?.name || '',
                parentCollection: c.data?.parentCollection || null,
            }));
            return { code: 0, data: { collections }, message: 'ok' };
        } catch (err: any) {
            return reply.code(err.statusCode || 502).send({ code: err.statusCode || 502, data: null, message: err.message });
        }
    });

    // ─── POST /api/zotero/items ────────────────────────────────
    fastify.post('/items', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
        const { projectId, q, tag, start = 0, limit = 25 } = request.body as any;
        try {
            const config = await requireConfig(email);
            const link = await loadProjectLink(email, Number(projectId));
            const base = buildLibraryBase(config, link?.library_scope || 'my');
            const params: any = {
                format: 'json',
                itemType: '-attachment',
                start: Number(start) || 0,
                limit: Math.min(Number(limit) || 25, 100),
                sort: 'dateModified',
                direction: 'desc',
            };
            if (q) params.q = q;
            if (tag) params.tag = tag;
            const url = link?.collection_key
                ? `${base}/collections/${link.collection_key}/items`
                : `${base}/items`;
            const resp = await axios.get(url, { headers: buildHeaders(config), params, timeout: 15000 });
            const items = (resp.data || []).map(slimItem);
            const total = Number(resp.headers['total-results'] || items.length);
            return { code: 0, data: { items, total, start: params.start, limit: params.limit }, message: 'ok' };
        } catch (err: any) {
            return reply.code(err.statusCode || 502).send({ code: err.statusCode || 502, data: null, message: err.message });
        }
    });

    // ─── POST /api/zotero/item ─────────────────────────────────
    fastify.post('/item', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
        const { projectId, itemKey } = request.body as any;
        if (!itemKey) return reply.code(400).send({ code: 400, data: null, message: 'Missing itemKey' });
        try {
            const config = await requireConfig(email);
            const link = await loadProjectLink(email, Number(projectId));
            const base = buildLibraryBase(config, link?.library_scope || 'my');
            const headers = buildHeaders(config);
            const [itemResp, childrenResp] = await Promise.all([
                axios.get(`${base}/items/${itemKey}`, { headers, timeout: 10000 }),
                axios.get(`${base}/items/${itemKey}/children`, { headers, timeout: 10000 }),
            ]);
            const item = slimItem(itemResp.data);
            const attachments = ((childrenResp.data || []) as any[])
                .filter((c) => c.data?.itemType === 'attachment')
                .map((c) => ({
                    key: c.key,
                    title: c.data?.title || c.data?.filename || 'attachment',
                    filename: c.data?.filename || c.data?.title || '',
                    contentType: c.data?.contentType || '',
                    linkMode: c.data?.linkMode || 'imported_file',
                }));
            return { code: 0, data: { item, attachments }, message: 'ok' };
        } catch (err: any) {
            return reply.code(err.statusCode || 502).send({ code: err.statusCode || 502, data: null, message: err.message });
        }
    });

    // ─── POST /api/zotero/download ─────────────────────────────
    fastify.post('/download', async (request, reply) => {
        const email = request.userEmail;
        if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
        const { projectId, itemKey, attachmentKey, attachmentTitle } = request.body as any;
        if (!itemKey || !attachmentKey) {
            return reply.code(400).send({ code: 400, data: null, message: 'Missing itemKey/attachmentKey' });
        }
        try {
            const config = await requireConfig(email);
            const link = await loadProjectLink(email, Number(projectId));
            const base = buildLibraryBase(config, link?.library_scope || 'my');
            const root = await resolveProjectRoot(Number(projectId), email);
            const headers = buildHeaders(config);

            // 确定文件名（先取附件元数据）
            let filename = attachmentTitle || '';
            try {
                const meta = await axios.get(`${base}/items/${attachmentKey}`, { headers, timeout: 10000 });
                filename = meta.data?.data?.filename || meta.data?.data?.title || filename;
            } catch { /* ignore, use fallback */ }
            filename = (filename || `${itemKey}.pdf`).replace(/[/\\:*?"<>|]/g, '_');

            const targetAbs = path.join(root, REFERENCES_DIR, filename);
            const fileAbs = resolveProjectPath(root, targetAbs);

            // 已存在则幂等返回
            try {
                await fs.access(fileAbs);
                const relativePath = '/' + path.relative(root, fileAbs).split(path.sep).join('/');
                return { code: 0, data: { relativePath, cached: true }, message: 'ok' };
            } catch { /* not exists, continue download */ }

            // 请求附件。本地 Zotero 会 302 到 file:// 协议（axios 无法跟随），
            // 因此禁用自动重定向，手动处理：file:// 直接读磁盘，http(s) 再下载。
            let fileData: Buffer;
            let firstResp: any;
            try {
                firstResp = await axios.get(`${base}/items/${attachmentKey}/file`, {
                    headers,
                    responseType: 'arraybuffer',
                    timeout: 120000,
                    maxRedirects: 0,
                    validateStatus: (s) => (s >= 200 && s < 300) || s === 301 || s === 302 || s === 303 || s === 307 || s === 308,
                });
            } catch (e: any) {
                throw new Error(`Failed to request attachment: ${e.message}`);
            }

            if (firstResp.status >= 200 && firstResp.status < 300) {
                fileData = normalizeTextToUtf8(Buffer.from(firstResp.data), firstResp.headers?.['content-type']);
            } else {
                const location = firstResp.headers?.location;
                if (!location) {
                    throw new Error('Attachment request returned no redirect location');
                }
                if (location.startsWith('file://')) {
                    // 本地模式：Zotero 返回本机文件路径，直接读取
                    let filePath = decodeURIComponent(location.replace(/^file:\/\//, ''));
                    if (/^\/[A-Za-z]:/.test(filePath)) {
                        filePath = filePath.slice(1); // Windows: file:///C:/... → C:/...
                    }
                    // file:// 读取没有响应头，仅按内容嗅探（仅文本会被转码）
                    fileData = normalizeTextToUtf8(await fs.readFile(filePath));
                } else {
                    // 远端模式：跟随 http(s) 重定向（S3 等）
                    const dlResp = await axios.get(location, {
                        responseType: 'arraybuffer',
                        timeout: 120000,
                        maxRedirects: 5,
                    });
                    fileData = normalizeTextToUtf8(Buffer.from(dlResp.data), dlResp.headers?.['content-type']);
                }
            }

            await fs.mkdir(path.dirname(fileAbs), { recursive: true });
            await fs.writeFile(fileAbs, fileData);

            const relativePath = '/' + path.relative(root, fileAbs).split(path.sep).join('/');
            return { code: 0, data: { relativePath, size: fileData.length }, message: 'ok' };
        } catch (err: any) {
            return reply.code(err.statusCode || 502).send({ code: err.statusCode || 502, data: null, message: err.message });
        }
    });
}
