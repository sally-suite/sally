import { FastifyInstance, FastifyRequest } from 'fastify';
import { randomUUID } from 'crypto';
import fsSync from 'fs';
import path from 'path';
import RelayDevice from '../models/relay_devices';
import { forwardRequest, isDeviceOnline, RelayError } from '../relay/gateway';
import { decodePayload, RelayResponseFrame } from '../relay/protocol';
import { buildCorsHeaders } from '../utils/cors';
import { recordAudit } from '../service/audit-log';
import { deriveTransitId, getTransitMeta, isInlineSafeType, resolveTransitDataPath, saveTransitFile, touchTransit } from '../service/relay-transit';

/**
 * Relay REST 路由（手机端/企业端 Web 共用，docs 第 6.2 / 6.3 节）：
 * - GET    /api/relay/devices               「我的电脑」设备列表（含在线状态）
 * - PUT    /api/relay/device/:deviceId      重命名设备
 * - DELETE /api/relay/device/:deviceId      吊销设备授权
 * - POST   /api/relay/device/:deviceId/exec 中继执行：请求封装为 WS 帧下发到
 *          桌面端，响应（含 SSE）按帧还原为标准 HTTP 流式响应返回调用方
 */

interface RelayExecBody {
    method?: string;
    path?: string;
    headers?: Record<string, string>;
    /** 请求体 base64（JSON 已由客户端编码，网关不解析业务内容） */
    bodyBase64?: string;
    reqId?: string;
}

/** 逐跳头：还原响应时由 Node 自行管理，不透传 */
const HOP_BY_HOP_HEADERS = new Set([
    'connection', 'keep-alive', 'transfer-encoding', 'upgrade',
    'proxy-authenticate', 'proxy-authorization', 'te', 'trailer',
]);

/**
 * 设备端响应里的 CORS 头一律丢弃：跨源口径由本网关面向调用方统一决定。
 *
 * 桌面端部分流式路由（如 `agent-loop` 的 SSE）在 `reply.raw.writeHead` 里硬编码了
 * `Access-Control-Allow-Origin: *`，这些头会随 header 帧回到网关。而网关拼响应头时
 * 用的是驼峰键（`buildCorsHeaders`），设备端头经 undici 读回后是**全小写**键——两者
 * 在 JS 对象里是不同键，展开合并不会去重，`writeHead` 于是发出两个
 * `Access-Control-Allow-Origin`，浏览器判定 CORS 违规直接掐断连接，调用方只看到
 * `TypeError: Failed to fetch`（非流式 JSON 响应因 `origin` 请求头被剥离、设备端不产
 * CORS 头，所以不受影响）。这里从源头剔除，改由网关单值注入。
 */
const CORS_RESPONSE_HEADERS = new Set([
    'access-control-allow-origin',
    'access-control-allow-credentials',
    'access-control-allow-methods',
    'access-control-allow-headers',
    'access-control-expose-headers',
    'access-control-max-age',
]);

function filterResponseHeaders(headers: Record<string, string>): Record<string, string> {
    const filtered: Record<string, string> = {};
    for (const [key, value] of Object.entries(headers || {})) {
        const lower = key.toLowerCase();
        if (HOP_BY_HOP_HEADERS.has(lower) || CORS_RESPONSE_HEADERS.has(lower)) continue;
        // 统一小写：避免设备端驼峰头与网关注入头键名大小写不一致造成重复响应头
        filtered[lower] = value;
    }
    return filtered;
}

function relayErrorResponse(reply: any, err: RelayError) {
    return reply.code(err.statusCode || 502).send({
        code: err.statusCode || 502,
        message: err.message,
        relayError: err.code,
    });
}

/** 云中转单文件上限：与 multipart 插件 limits.fileSize、桌面端校验保持一致（docs 6.5） */
const MAX_TRANSIT_FILE_BYTES = 50 * 1024 * 1024;

/**
 * 上行暂存目标路径的粗校验：允许 `/docs/a.png` 这种「项目根相对」写法（桌面端
 * resolveProjectPath 的既有约定），拒绝 `~`、`..` 段与超长路径。
 * 真正的落地校验在桌面端做——只有它知道项目根在哪，见 routes/file.ts pull-transit。
 */
function isStashablePath(filePath: string): boolean {
    if (!filePath || filePath.length > 1000) return false;
    if (filePath.startsWith('~')) return false;
    return !filePath.split(/[\\/]/).includes('..');
}

export async function relayRoutes(fastify: FastifyInstance) {
    // ── 设备列表（手机端「我的电脑」/ 企业端 Web 设备管理共用） ──
    fastify.get('/devices', async (request) => {
        const userId = request.userId;
        const rows = await RelayDevice.findAll({
            where: { userId, revokedAt: null } as any,
            order: [['authorizedAt', 'ASC']],
        });
        const onlineIds = new Set<string>();
        // 在线状态来自注册表（docs 6.4/12.2：实时在线不进 DB；单进程内存 / 多实例 Redis）
        for (const row of rows) {
            if (await isDeviceOnline(row.deviceId)) onlineIds.add(row.deviceId);
        }
        return {
            code: 0,
            data: rows.map((row) => ({
                id: row.id,
                deviceId: row.deviceId,
                deviceName: row.deviceName || row.deviceId,
                platform: row.platform,
                appVersion: row.appVersion,
                online: onlineIds.has(row.deviceId),
                authorizedAt: row.authorizedAt,
                lastOnlineAt: row.lastOnlineAt,
            })),
        };
    });

    // ── 重命名设备 ──
    fastify.put('/device/:deviceId', async (request, reply) => {
        const userId = request.userId;
        const deviceId = (request.params as any).deviceId;
        const deviceName = String((request.body as any)?.deviceName || '').trim().slice(0, 100);
        if (!deviceName) {
            return reply.code(400).send({ code: 400, message: 'deviceName is required' });
        }
        const row = await RelayDevice.findOne({ where: { userId, deviceId, revokedAt: null } as any });
        if (!row) {
            return reply.code(404).send({ code: 404, message: 'Device not found' });
        }
        await row.update({ deviceName });
        return { code: 0, data: { deviceId, deviceName } };
    });

    // ── 吊销设备授权 ──
    fastify.delete('/device/:deviceId', async (request, reply) => {
        const userId = request.userId;
        const deviceId = (request.params as any).deviceId;
        const row = await RelayDevice.findOne({ where: { userId, deviceId, revokedAt: null } as any });
        if (!row) {
            return reply.code(404).send({ code: 404, message: 'Device not found' });
        }
        await row.update({ revokedAt: new Date() });
        void recordAudit({
            email: request.userEmail,
            path: `/api/relay/device/${deviceId}`,
            method: 'DELETE',
            body: { action: 'revoke-device', deviceName: row.deviceName },
        });
        return { code: 0, data: { deviceId } };
    });

    // ── 中继执行（核心）：HTTP-over-WS 转发 + 流式还原 ──
    fastify.post('/device/:deviceId/exec', async (request, reply) => {
        const userId = request.userId;
        const deviceId = (request.params as any).deviceId;
        const execBody = (request.body || {}) as RelayExecBody;
        const method = String(execBody.method || 'GET').toUpperCase();
        const path = String(execBody.path || '');
        if (!path.startsWith('/')) {
            return reply.code(400).send({ code: 400, message: 'exec.path must be an absolute path' });
        }
        const bodyBuf = execBody.bodyBase64 ? Buffer.from(execBody.bodyBase64, 'base64') : undefined;

        // 审计：谁在何时对哪台电脑执行了什么路径（docs 第 11 节安全对策）
        void recordAudit({
            email: request.userEmail,
            path: `/api/relay/device/${deviceId}/exec`,
            method,
            body: { targetPath: path, targetMethod: method },
            ip: (request.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || request.ip,
            userAgent: request.headers['user-agent'] as string,
        });

        const startedAt = Date.now();
        let status = 200;
        let headersWritten = false;
        let streamEnded = false;

        try {
            const result = await forwardRequest(deviceId, userId, {
                method,
                path,
                headers: execBody.headers || {},
                body: bodyBuf,
            }, {
                // 流式还原生命周期（网关保证帧序：status → header → data* → end|error）：
                // header 帧回调先于 promise resolve，随后 data 帧持续泵入，end/error 收尾。
                // header 后调用方连接保持打开（reply.hijack），直到收到 end 帧。
                onChunk: (frame: RelayResponseFrame) => {
                    switch (frame.kind) {
                        case 'status':
                            status = parseInt(frame.payload || '200', 10) || 200;
                            break;
                        case 'header': {
                            if (!headersWritten) {
                                const frameHeaders = JSON.parse(
                                    frame.payload ? decodePayload(frame.payload).toString('utf-8') : '{}');
                                reply.raw.writeHead(status, {
                                    ...filterResponseHeaders(frameHeaders),
                                    ...buildCorsHeaders(request),
                                });
                                headersWritten = true;
                            }
                            break;
                        }
                        case 'data':
                            if (headersWritten) {
                                reply.raw.write(decodePayload(frame.payload));
                            }
                            break;
                        case 'end':
                            streamEnded = true;
                            if (headersWritten) {
                                reply.raw.end();
                            }
                            break;
                        case 'error':
                            // error 帧只能尽力收尾（SSE 语义下调用方读到不完整流）
                            streamEnded = true;
                            if (headersWritten) {
                                try { reply.raw.end(); } catch { /* ignore */ }
                            }
                            break;
                    }
                },
            });

            // promise 在 header 帧到达时 resolve。流式响应（SSE/大文件）此时不能
            // 结束响应 —— 保持 hijack 状态等后续 data/end 帧；仅当设备端已收尾
            // （buffer 模式或零长度响应）才在此兜底结束。
            if (!streamEnded && headersWritten) {
                return reply.hijack();
            }
            status = result.status;
            if (!headersWritten) {
                // 兜底：设备端未按协议发 header 帧（理论不可达）
                const headers = {
                    ...filterResponseHeaders(result.headers),
                    ...buildCorsHeaders(request),
                };
                reply.raw.writeHead(status, headers);
                headersWritten = true;
                if (result.body && result.body.length > 0) {
                    reply.raw.write(result.body);
                }
                reply.raw.end();
            }
            return reply.hijack();
        } catch (err: any) {
            const relayErr: RelayError = err instanceof RelayError
                ? err
                : new RelayError('RELAY_INTERNAL', 500, err?.message || 'relay error');
            void recordAudit({
                email: request.userEmail,
                path: `/api/relay/device/${deviceId}/exec`,
                method,
                body: { targetPath: path, error: relayErr.message },
                status: relayErr.statusCode,
                success: false,
                durationMs: Date.now() - startedAt,
            });
            if (headersWritten) {
                // 流已开始：只能中断连接（调用方读流会得到不完整数据）
                try { reply.raw.end(); } catch { /* ignore */ }
                return reply.hijack();
            }
            return relayErrorResponse(reply, relayErr);
        }
    });

    // ── 文件云中转：下发取文件指令（docs 6.5，文件字节不经中继 WS） ──
    // 调用方只需一个小 JSON：{projectId, filePath}。企业服按源文件身份派生 transitId
    // 后经 exec 通道把指令转发给桌面端，桌面端读本地文件并用其企业源凭证 HTTPS
    // multipart 回传到 /transit/upload 暂存；回环响应解包后把 downloadPath
    // 返回给调用方，随后调用方直接 GET /file-transit/:transitId 取文件流。
    fastify.post('/device/:deviceId/transit', async (request, reply) => {
        const userId = request.userId;
        const deviceId = (request.params as any).deviceId;
        const { projectId, filePath } = (request.body || {}) as { projectId?: number | string; filePath?: string };
        const projectIdNum = Number(projectId);
        const filePathStr = String(filePath || '').trim();
        if ((projectId === undefined || projectId === null || projectId === '') || Number.isNaN(projectIdNum)) {
            return reply.code(400).send({ code: 400, message: 'projectId is required' });
        }
        if (!filePathStr) {
            return reply.code(400).send({ code: 400, message: 'filePath is required' });
        }

        // 幂等：同一源文件（设备 + 项目 + 项目内路径）固定映射到同一个暂存对象。
        // 已暂存过则把它的 srcMtimeMs 作为「期望值」下发，桌面端比对本地 mtime 后
        // 决定直接确认（零字节）还是重传覆盖，避免反复打开同一文件反复上传。
        const transitId = deriveTransitId(deviceId, projectIdNum, filePathStr);
        const startedAt = Date.now();
        const existing = await getTransitMeta(transitId);
        // 只复用同账号的暂存副本（同设备必然同账号，此处为纵深防御）
        const reusable = !!existing && existing.userId === userId;
        try {
            // buffer 模式：桌面端回环响应是小 JSON（暂存完成确认），等 end 帧
            // 聚合返回。header 时限放宽到 120s：桌面端要先读文件再上传企业服。
            const result = await forwardRequest(deviceId, userId, {
                method: 'POST',
                path: '/api/file/upload-transit',
                headers: { 'Content-Type': 'application/json' },
                body: Buffer.from(JSON.stringify({
                    transitId,
                    projectId: projectIdNum,
                    filePath: filePathStr,
                    expectedMtimeMs: reusable ? existing!.srcMtimeMs : undefined,
                    expectedSize: reusable ? existing!.size : undefined,
                }), 'utf-8'),
            }, { headerTimeoutMs: 120_000 });

            let payload: any = null;
            try {
                payload = result.body ? JSON.parse(result.body.toString('utf-8')) : null;
            } catch { /* 桌面端返回了非 JSON */ }
            if (!payload || payload.code !== 0) {
                // 桌面端路由级错误带 message，fastify 全局错误处理器带 error 字段
                const message = payload?.message || payload?.error || 'Device failed to upload transit file';
                void recordAudit({
                    email: request.userEmail,
                    path: `/api/relay/device/${deviceId}/transit`,
                    method: 'POST',
                    body: { targetPath: filePathStr, transitId, error: message },
                    status: 502,
                    success: false,
                    durationMs: Date.now() - startedAt,
                });
                return reply.code(502).send({ code: 502, message });
            }

            // 命中缓存：桌面端确认源文件未变、没有回传任何字节，直接续期复用副本
            if (payload.data?.notModified === true && reusable && existing) {
                await touchTransit(transitId, true);
                void recordAudit({
                    email: request.userEmail,
                    path: `/api/relay/device/${deviceId}/transit`,
                    method: 'POST',
                    body: { action: 'file-transit-reuse', targetPath: filePathStr, transitId, size: existing.size },
                    status: 200,
                    success: true,
                    durationMs: Date.now() - startedAt,
                });
                return {
                    code: 0,
                    data: {
                        transitId,
                        fileName: existing.fileName,
                        size: existing.size,
                        contentType: existing.contentType,
                        reused: true,
                        downloadPath: `/api/relay/file-transit/${transitId}`,
                    },
                };
            }

            void recordAudit({
                email: request.userEmail,
                path: `/api/relay/device/${deviceId}/transit`,
                method: 'POST',
                body: { action: 'file-transit', targetPath: filePathStr, transitId, size: payload.data?.size },
                status: 200,
                success: true,
                durationMs: Date.now() - startedAt,
            });
            return {
                code: 0,
                data: {
                    transitId,
                    fileName: payload.data?.fileName || path.basename(filePathStr),
                    size: payload.data?.size,
                    contentType: payload.data?.contentType,
                    // 不带 token：由前端拼接 ?token=<JWT>（下载路由同账号校验）
                    downloadPath: `/api/relay/file-transit/${transitId}`,
                },
            };
        } catch (err: any) {
            const relayErr: RelayError = err instanceof RelayError
                ? err
                : new RelayError('RELAY_INTERNAL', 500, err?.message || 'relay transit error');
            void recordAudit({
                email: request.userEmail,
                path: `/api/relay/device/${deviceId}/transit`,
                method: 'POST',
                body: { targetPath: filePathStr, transitId, error: relayErr.message },
                status: relayErr.statusCode,
                success: false,
                durationMs: Date.now() - startedAt,
            });
            return relayErrorResponse(reply, relayErr);
        }
    });

    // ── 文件云中转：指挥桌面端拉回上行暂存并写入项目（docs 6.5 / 14.2 A#1） ──
    // 上传方向的「下行」半程：调用方（企业端 Web / 手机端）先用 /transit/stash 把待写入
    // 的字节暂存到这里，再调本路由让桌面端按同一个 transitId 拉回落盘。exec 信令通道里
    // 只有这条小 JSON 与结果，文件字节走桌面端主动发起的 HTTPS 下载。
    fastify.post('/device/:deviceId/transit/pull', async (request, reply) => {
        const userId = request.userId;
        const deviceId = (request.params as any).deviceId;
        const { projectId, filePath, overwrite } = (request.body || {}) as {
            projectId?: number | string; filePath?: string; overwrite?: boolean;
        };
        const projectIdNum = Number(projectId);
        const filePathStr = String(filePath || '').trim();
        if ((projectId === undefined || projectId === null || projectId === '') || Number.isNaN(projectIdNum)) {
            return reply.code(400).send({ code: 400, message: 'projectId is required' });
        }
        if (!isStashablePath(filePathStr)) {
            return reply.code(400).send({ code: 400, message: 'filePath must be a path inside the project' });
        }
        // transitId 与 stash 同源派生（设备 + 项目 + 项目内路径），先确认暂存对象在位
        const transitId = deriveTransitId(deviceId, projectIdNum, filePathStr);
        const meta = await getTransitMeta(transitId);
        if (!meta || meta.userId !== userId) {
            return reply.code(404).send({ code: 404, message: 'Stash not found or expired' });
        }

        const startedAt = Date.now();
        try {
            // header 时限放宽到 300s：桌面端要先从企业服拉完字节（≤50MB）再写盘；
            // 桌面端自身的拉取超时更短（240s），保证错误信息由桌面端给出。
            const result = await forwardRequest(deviceId, userId, {
                method: 'POST',
                path: '/api/file/pull-transit',
                headers: { 'Content-Type': 'application/json' },
                body: Buffer.from(JSON.stringify({
                    transitId,
                    projectId: projectIdNum,
                    filePath: filePathStr,
                    overwrite: overwrite !== false,
                }), 'utf-8'),
            }, { headerTimeoutMs: 300_000 });

            let payload: any = null;
            try {
                payload = result.body ? JSON.parse(result.body.toString('utf-8')) : null;
            } catch { /* 桌面端返回了非 JSON */ }
            if (!payload || payload.code !== 0) {
                const message = payload?.message || payload?.error || 'Device failed to pull transit file';
                void recordAudit({
                    email: request.userEmail,
                    path: `/api/relay/device/${deviceId}/transit/pull`,
                    method: 'POST',
                    body: { targetPath: filePathStr, transitId, error: message },
                    status: 502,
                    success: false,
                    durationMs: Date.now() - startedAt,
                });
                return reply.code(502).send({ code: 502, message });
            }
            void recordAudit({
                email: request.userEmail,
                path: `/api/relay/device/${deviceId}/transit/pull`,
                method: 'POST',
                body: { action: 'file-pull-transit', targetPath: filePathStr, transitId, size: payload.data?.size },
                status: 200,
                success: true,
                durationMs: Date.now() - startedAt,
            });
            return { code: 0, data: { transitId, ...(payload.data || {}) } };
        } catch (err: any) {
            const relayErr: RelayError = err instanceof RelayError
                ? err
                : new RelayError('RELAY_INTERNAL', 500, err?.message || 'relay transit pull error');
            void recordAudit({
                email: request.userEmail,
                path: `/api/relay/device/${deviceId}/transit/pull`,
                method: 'POST',
                body: { targetPath: filePathStr, transitId, error: relayErr.message },
                status: relayErr.statusCode,
                success: false,
                durationMs: Date.now() - startedAt,
            });
            return relayErrorResponse(reply, relayErr);
        }
    });

    // ── 文件云中转：桌面端上传暂存（multipart，桌面端企业源 JWT 鉴权） ──
    fastify.post('/transit/upload', async (request, reply) => {
        const userId = request.userId;
        const query = (request.query || {}) as Record<string, unknown>;
        const transitId = String(query.transitId || '').trim();
        if (!transitId) {
            return reply.code(400).send({ code: 400, message: 'transitId is required' });
        }
        const file = await request.file();
        if (!file) {
            return reply.code(400).send({ code: 400, message: 'No file provided' });
        }
        // 源文件指纹由桌面端随上传回传（它才是 mtime 的权威来源），仅用于幂等与审计；
        // 不参与路径拼接（路径只用 UUID 形态的 transitId），因此不引入穿越风险
        const srcMtimeMs = Number(query.mtimeMs);
        const srcProjectId = Number(query.projectId);
        const multipartChunks: Uint8Array[] = [];
        for await (const chunk of file.file) {
            // 归一化为 Uint8Array（multipart 流的 Buffer 与本地 lib 的 Buffer 变体不一致）
            multipartChunks.push(chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk as ArrayLike<number>));
        }
        try {
            const meta = await saveTransitFile({
                transitId,
                userId,
                fileName: file.filename || transitId,
                contentType: file.mimetype || 'application/octet-stream',
                // 上限 50MB，由 multipart 插件的 fileSize 限制兜底
                data: Buffer.concat(multipartChunks),
                srcProjectId: Number.isFinite(srcProjectId) ? srcProjectId : undefined,
                srcFilePath: typeof query.filePath === 'string' ? query.filePath.slice(0, 1000) : undefined,
                srcMtimeMs: Number.isFinite(srcMtimeMs) ? srcMtimeMs : undefined,
            });
            return { code: 0, data: { transitId: meta.transitId, fileName: meta.fileName, size: meta.size } };
        } catch (err: any) {
            return reply.code(400).send({ code: 400, message: err?.message || 'Invalid transitId' });
        }
    });

    // ── 文件云中转：上行暂存（浏览器 multipart → 企业服，docs 6.5 / 14.2 A#1） ──
    // 与 /transit/upload 方向相反：那个由桌面端回环调用（电脑 → 云，供预览下载），
    // 这个由上传发起方调用（云 → 电脑）。transitId 同样按「设备 + 项目 + 项目内路径」
    // 派生，所以同一目标文件的重复上传收敛到同一个暂存对象，不攒孤儿副本；
    // 桌面端拉取完成后由 TTL（1 小时滑动过期）自动清理。
    fastify.post('/transit/stash', async (request, reply) => {
        const userId = request.userId;
        const query = (request.query || {}) as Record<string, unknown>;
        const deviceId = String(query.deviceId || '').trim();
        const projectIdNum = Number(query.projectId);
        const filePathStr = String(query.filePath || '').trim();
        if (!deviceId) {
            return reply.code(400).send({ code: 400, message: 'deviceId is required' });
        }
        if (query.projectId === undefined || query.projectId === '' || Number.isNaN(projectIdNum)) {
            return reply.code(400).send({ code: 400, message: 'projectId is required' });
        }
        if (!isStashablePath(filePathStr)) {
            return reply.code(400).send({ code: 400, message: 'filePath must be a path inside the project' });
        }
        // 设备必须属于当前账号：否则等于替别人的电脑准备写入指令
        const device = await RelayDevice.findOne({ where: { userId, deviceId, revokedAt: null } as any });
        if (!device) {
            return reply.code(404).send({ code: 404, message: 'Device not found' });
        }
        const file = await request.file();
        if (!file) {
            return reply.code(400).send({ code: 400, message: 'No file provided' });
        }
        const chunks: Uint8Array[] = [];
        for await (const chunk of file.file) {
            chunks.push(chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk as ArrayLike<number>));
        }
        const data = Buffer.concat(chunks);
        // 超限由 multipart 插件（50MB）兜底：截断标记 + 显式校验，避免半份文件被暂存
        if (file.file.truncated || data.length > MAX_TRANSIT_FILE_BYTES) {
            return reply.code(413).send({ code: 413, message: 'File too large for transit (max 50MB)' });
        }
        const transitId = deriveTransitId(deviceId, projectIdNum, filePathStr);
        try {
            const meta = await saveTransitFile({
                transitId,
                userId,
                fileName: file.filename || path.basename(filePathStr),
                contentType: file.mimetype || 'application/octet-stream',
                data,
                srcProjectId: projectIdNum,
                srcFilePath: filePathStr.slice(0, 1000),
            });
            void recordAudit({
                email: request.userEmail,
                path: '/api/relay/transit/stash',
                method: 'POST',
                body: { deviceId, targetPath: filePathStr, transitId, size: meta.size },
                status: 200,
                success: true,
            });
            return { code: 0, data: { transitId, fileName: meta.fileName, size: meta.size } };
        } catch (err: any) {
            return reply.code(400).send({ code: 400, message: err?.message || 'Invalid transit target' });
        }
    });

    // ── 文件云中转：取回（同账号 JWT / ?token=，auth 插件已支持 query token） ──
    // ?disposition=inline 供预览（<img>/<iframe>/PDF）使用，但只在类型安全时生效；
    // 默认仍是 attachment，保持既有下载语义不变。
    fastify.get('/file-transit/:transitId', async (request, reply) => {
        const userId = request.userId;
        const transitId = String((request.params as any).transitId || '');
        const wantInline = String((request.query as any)?.disposition || '').toLowerCase() === 'inline';
        const meta = await getTransitMeta(transitId);
        if (!meta) {
            return reply.code(404).send({ code: 404, message: 'Transit file not found or expired' });
        }
        if (meta.userId !== userId) {
            return reply.code(403).send({ code: 403, message: 'Forbidden' });
        }
        const inline = wantInline && isInlineSafeType(meta.contentType);
        const stream = fsSync.createReadStream(resolveTransitDataPath(transitId));
        reply
            .type(meta.contentType || 'application/octet-stream')
            .header('Content-Length', meta.size)
            .header(
                'Content-Disposition',
                `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(meta.fileName)}`,
            )
            // nosniff 必配：transit 内容是用户桌面文件，禁止浏览器嗅探出 HTML 后当页面执行
            .header('X-Content-Type-Options', 'nosniff')
            // no-store 在 transitId 改为确定性派生后尤其重要：同一 URL 可能已被
            // 重传覆盖（源文件改过），不能让浏览器缓存出旧内容
            .header('Cache-Control', 'no-store');
        // 滑动续期：正在被查看的文件不会被清理掉（内部按 5 分钟节流写盘）
        await touchTransit(transitId);
        return reply.send(stream);
    });
}
