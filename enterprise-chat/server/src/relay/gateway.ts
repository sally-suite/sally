import { WebSocketServer, WebSocket } from 'ws';
import type { FastifyInstance } from 'fastify';
import type { IncomingMessage } from 'http';
import { randomUUID } from 'crypto';
import pLimit from 'p-limit';
import RelayDevice from '../models/relay_devices';
import { recordAudit } from '../service/audit-log';
import {
    deviceRegistry,
    registryDistributed,
    tunnelKeyOf,
    RELAY_INSTANCE_ID,
    type DevicePresence,
} from './device-registry';
import {
    startCommandListener,
    publishCommand,
    publishResponseFrame,
    subscribeResponse,
    releaseResponse,
} from './bus';
import {
    RelayRequestFrame,
    RelayResponseFrame,
    RelayForwardResult,
    encodeBody,
    decodePayload,
} from './protocol';

/**
 * Relay 网关（docs 第 6.1 / 12.2 节，Phase 2 多实例版）：
 * - 本地：维护本进程持有的桌面端 WS 连接（deviceSockets），presence 写入注册表
 *   （单进程 = 内存 Map；多实例 = Redis，跨进程全局可见）；
 * - 转发 forwardRequest()：目标设备在本进程 → 直接写 socket（Phase 1 快路径）；
 *   在其它进程 → 命令帧经 bus 投递给持有进程，响应帧经 bus 回流喂给同一套
 *   pending 状态机（status→header→data*→end|error 语义完全复用）；
 * - REDIS_URL 未设置时所有跨进程分支不可达，行为与 Phase 1 完全一致。
 *
 * **寻址单位是「隧道」（deviceId + userId），不是裸 deviceId**（docs 6.4 / 14.2 A#10）：
 * 桌面端可同时连接多个云端账号，为每个企业源各建一条隧道；一台电脑因此可以在网关上
 * 同时存在 N 条互不干扰的连接。所有表键（deviceSockets / deviceLimits / presence /
 * bus 命令帧）统一用 tunnelKeyOf()，归属校验由「按 userId 分片」这一结构本身保证。
 */

const HEARTBEAT_INTERVAL_MS = 30_000;
// status/header 帧必须在该时限内到达（对应回环请求建立连接 + 首字节）；
// 流式请求在 header 到达后即停止计时，允许 agent-loop 长时间运行。
const HEADER_TIMEOUT_MS = 30_000;
// 单设备并发在途请求数上限：防止大文件传输把信令通道打满（docs 12.3）
const MAX_CONCURRENT_PER_DEVICE = 4;
// 单条流式请求的最长保留时间（header 之后等待 data/end 帧的上限）
const STREAM_MAX_MS = 10 * 60_000;

export class RelayError extends Error {
    code: string;
    statusCode: number;
    constructor(code: string, statusCode: number, message?: string) {
        super(message || code);
        this.code = code;
        this.statusCode = statusCode;
    }
}

interface PendingEntry {
    reqId: string;
    /** 本进程持有 socket 的请求才有 conn；跨进程请求为 undefined（按隧道归属清理） */
    conn?: DeviceConnection;
    /** 隧道键（deviceId:userId）：同一台电脑不同账号的在途请求互不影响 */
    tunnelKey: string;
    deviceId: string;
    /** stream 模式：每帧回调（exec 路由用它向调用方实时泵流） */
    onChunk?: (frame: RelayResponseFrame) => void;
    /** buffer 模式：收齐 data 帧后随 resolve 返回 */
    buffer?: Buffer[];
    /** stream 模式下 header 帧到达即 resolve 一次，后续帧只走 onChunk */
    settled: boolean;
    status?: number;
    headers?: Record<string, string>;
    resolve: (result: RelayForwardResult & { body?: Buffer }) => void;
    reject: (err: RelayError) => void;
    headerTimer: NodeJS.Timeout;
    /** stream 模式：header settle 后启动的总时长上限，防止调用方消失导致 entry 泄漏 */
    streamTimer?: NodeJS.Timeout;
    /** 多实例模式：本 entry 走 bus 路径，终止时需释放响应通道订阅 */
    viaBus?: boolean;
}

interface DeviceConnection {
    /** 隧道键（deviceId:userId），deviceSockets 的 Map 键 */
    tunnelKey: string;
    deviceId: string;
    userId: string;
    email: string;
    deviceName: string;
    platform: string;
    connectedAt: number;
    socket: WebSocket;
}

/** 本进程持有的桌面端 WS 连接，键为隧道（一台电脑可同时挂多个企业账号） */
const deviceSockets = new Map<string, DeviceConnection>();
const pending = new Map<string, PendingEntry>();
// 每隧道并发限制（p-limit 排队）
const deviceLimits = new Map<string, ReturnType<typeof pLimit>>();

function limitFor(tunnelKey: string) {
    let limit = deviceLimits.get(tunnelKey);
    if (!limit) {
        limit = pLimit(MAX_CONCURRENT_PER_DEVICE);
        deviceLimits.set(tunnelKey, limit);
    }
    return limit;
}

/** 提前返回（header 帧到达）：stream 模式下 entry 保留在 pending，直到终止帧 */
function settle(entry: PendingEntry, result: RelayForwardResult & { body?: Buffer }) {
    if (entry.settled) return;
    entry.settled = true;
    clearTimeout(entry.headerTimer);
    // 流式总时长上限：网关不做无限期占用（正常 agent-loop 远小于该值）
    entry.streamTimer = setTimeout(() => {
        retireEntry(entry, { reject: new RelayError('DEVICE_TIMEOUT', 504, 'stream retention limit exceeded') });
    }, STREAM_MAX_MS);
    entry.streamTimer.unref?.();
    entry.resolve(result);
}

/** 终止帧（end/error）或异常中断：从 pending 移除，未 settle 过则完成/拒绝 promise */
function retireEntry(entry: PendingEntry, outcome: { resolve?: RelayForwardResult & { body?: Buffer }; reject?: RelayError }) {
    pending.delete(entry.reqId);
    if (entry.streamTimer) clearTimeout(entry.streamTimer);
    if (entry.viaBus) {
        void releaseResponse(entry.reqId).catch(() => {});
    }
    if (entry.settled) {
        // stream 模式已提前 resolve：此后异常终止（流超时长 / 设备断连）调用方无从得知，
        // reply.raw 会一直挂着。补发一个 error 帧让 exec 路由收尾连接。
        if (outcome.reject) {
            entry.onChunk?.({
                type: 'response',
                reqId: entry.reqId,
                seq: -1,
                kind: 'error',
                payload: outcome.reject.message,
            });
        }
        return;
    }
    entry.settled = true;
    clearTimeout(entry.headerTimer);
    if (outcome.reject) entry.reject(outcome.reject);
    else entry.resolve(outcome.resolve!);
}

function abortEntry(entry: PendingEntry, err: RelayError) {
    retireEntry(entry, { reject: err });
}

/** 隧道断开/重连顶替：按隧道键清理在途请求（本地 conn 与 bus 路径均含），不影响同一电脑其它账号的会话 */
function failPendingForTunnel(tunnelKey: string, message: string) {
    for (const entry of Array.from(pending.values())) {
        if (entry.tunnelKey === tunnelKey) {
            abortEntry(entry, new RelayError('DEVICE_DISCONNECTED', 502, message));
        }
    }
}

function presenceOf(conn: DeviceConnection): DevicePresence {
    return {
        deviceId: conn.deviceId,
        userId: conn.userId,
        email: conn.email,
        deviceName: conn.deviceName,
        platform: conn.platform,
        connectedAt: conn.connectedAt,
        instanceId: RELAY_INSTANCE_ID,
    };
}

/**
 * 响应帧状态机（本地 socket 与 bus 回流共用）：
 * seq 排序、buffer 聚合、stream 泵帧、终止收尾均在 pending entry 上完成。
 */
function handleResponseFrame(entry: PendingEntry, frame: RelayResponseFrame) {
    try {
        switch (frame.kind) {
            case 'status':
                entry.status = parseInt(frame.payload || '200', 10) || 200;
                break;
            case 'header':
                entry.headers = JSON.parse(frame.payload ? decodePayload(frame.payload).toString('utf-8') : '{}');
                entry.onChunk?.(frame);
                // 仅 stream 模式在 header 提前返回（后续帧由 onChunk 持续推送）；
                // buffer 模式必须等 end 帧聚合 body 后才 resolve，否则 body 恒为空。
                if (entry.onChunk) {
                    settle(entry, { status: entry.status ?? 200, headers: entry.headers || {} });
                }
                break;
            case 'data':
                if (entry.buffer) entry.buffer.push(decodePayload(frame.payload));
                entry.onChunk?.(frame);
                break;
            case 'end':
                entry.onChunk?.(frame);
                retireEntry(entry, {
                    resolve: {
                        status: entry.status ?? 200,
                        headers: entry.headers || {},
                        body: entry.buffer ? Buffer.concat(entry.buffer as Uint8Array[]) : undefined,
                    },
                });
                break;
            case 'error':
                entry.onChunk?.(frame);
                retireEntry(entry, {
                    reject: new RelayError('DEVICE_EXEC_ERROR', 502, decodePayload(frame.payload).toString('utf-8') || 'device execution error'),
                });
                break;
        }
    } catch (err: any) {
        abortEntry(entry, new RelayError('RELAY_INTERNAL', 500, err?.message || 'relay internal error'));
    }
}

/**
 * 转发一次 HTTP 请求到指定桌面设备。
 * - stream 模式（传 onChunk）：Promise 在收到 header 帧时 resolve，后续 data/end
 *   帧通过 onChunk 送达，由调用方负责还原流（SSE）；
 * - buffer 模式：Promise 在 end 帧时 resolve，body 为聚合后的完整响应体。
 * 多实例模式下目标设备可能在其它进程：先订阅响应通道再投递命令帧，
 * 两帧路径均复用同一 pending 状态机，调用方语义完全一致。
 */
export async function forwardRequest(
    deviceId: string,
    userId: string,
    request: { method: string; path: string; headers?: Record<string, string>; body?: Buffer | string },
    opts: { onChunk?: (frame: RelayResponseFrame) => void; headerTimeoutMs?: number } = {},
): Promise<RelayForwardResult & { body?: Buffer }> {
    const tunnelKey = tunnelKeyOf(deviceId, userId);
    // 按 (deviceId, userId) 取隧道 presence：查不到即「该账号没有连到这台电脑」，
    // 归属校验由键本身完成，不再需要跨账号的 403 判定（docs 6.4 / 14.2 A#10）。
    const presence = await deviceRegistry.get(deviceId, userId);
    if (!presence) {
        throw new RelayError('DEVICE_OFFLINE', 409, 'Device is not connected to your account');
    }

    const distributed = registryDistributed();
    const remote = distributed && presence.instanceId !== RELAY_INSTANCE_ID;
    // 非分布式，或分布式但 presence 归属本进程：走本地 socket
    const conn = !remote ? deviceSockets.get(tunnelKey) : undefined;
    if (!distributed && !conn) {
        // presence 在内存注册表中但 socket 已消失（极窄竞态）：判离线
        throw new RelayError('DEVICE_OFFLINE', 409, 'Device is not online');
    }

    const limit = limitFor(tunnelKey);
    return limit(() => new Promise<RelayForwardResult & { body?: Buffer }>((resolve, reject) => {
        const reqId = randomUUID();
        const entry: PendingEntry = {
            reqId,
            conn,
            tunnelKey,
            deviceId,
            onChunk: opts.onChunk,
            buffer: opts.onChunk ? undefined : ([] as Buffer[]),
            settled: false,
            resolve,
            reject,
            headerTimer: setTimeout(() => {
                abortEntry(entry, new RelayError('DEVICE_TIMEOUT', 504, `Device did not respond within ${opts.headerTimeoutMs ?? HEADER_TIMEOUT_MS}ms`));
            }, opts.headerTimeoutMs ?? HEADER_TIMEOUT_MS),
            viaBus: remote,
        };
        pending.set(reqId, entry);

        const frame: RelayRequestFrame = {
            type: 'request',
            reqId,
            method: request.method,
            path: request.path,
            headers: request.headers || {},
            bodyBase64: encodeBody(request.body),
        };

        if (remote) {
            // 跨进程路径：先订阅响应通道（await 生效），再投递命令帧，避免丢首批帧
            void subscribeResponse(reqId, (respFrame) => {
                if (pending.get(reqId) === entry) handleResponseFrame(entry, respFrame);
            })
                .then(() => publishCommand(presence.instanceId, tunnelKey, frame))
                .catch((err: any) => {
                    abortEntry(entry, new RelayError('RELAY_BUS_FAILED', 502, err?.message || 'relay bus delivery failed'));
                });
            return;
        }

        if (conn) {
            try {
                conn.socket.send(JSON.stringify(frame));
            } catch (err: any) {
                abortEntry(entry, new RelayError('DEVICE_SEND_FAILED', 502, err?.message || 'send failed'));
            }
        }
    }));
}

/**
 * 多实例模式：其它进程发来的命令帧落到本进程 —— 若本进程正持有该设备 socket，
 * 直接写入；桌面端响应帧经 socket message 回调泵回 bus（见 handleConnection）。
 * 设备不在本进程（presence 僵尸/进程切换竞态）则回 error 帧让调用方快速失败。
 */
function handleRemoteCommand(tunnelKey: string, frame: RelayRequestFrame): void {
    const conn = deviceSockets.get(tunnelKey);
    const sendErrorBack = (message: string) => {
        void publishResponseFrame(frame.reqId, {
            type: 'response',
            reqId: frame.reqId,
            seq: 0,
            kind: 'error',
            payload: Buffer.from(message, 'utf-8').toString('base64'),
        }).catch(() => {});
    };
    if (!conn) {
        sendErrorBack('device not connected on this instance');
        return;
    }
    try {
        conn.socket.send(JSON.stringify(frame));
    } catch (err: any) {
        sendErrorBack(err?.message || 'send failed');
    }
}

function parseConnectQuery(url: string): Record<string, string> {
    const query: Record<string, string> = {};
    const idx = url.indexOf('?');
    if (idx < 0) return query;
    for (const pair of url.slice(idx + 1).split('&')) {
        const eq = pair.indexOf('=');
        if (eq > 0) {
            query[decodeURIComponent(pair.slice(0, eq))] = decodeURIComponent(pair.slice(eq + 1));
        }
    }
    return query;
}

/**
 * 把 relay WS 网关挂到 Fastify 底层 HTTP server 上（升级路径 /relay）。
 * 在 app.listen 完成后调用。
 */
export function attachRelayGateway(fastify: FastifyInstance) {
    const wss = new WebSocketServer({ noServer: true });

    // 多实例模式：订阅命令通道，处理发给本实例的转发请求
    if (registryDistributed()) {
        startCommandListener((msg) => {
            handleRemoteCommand(msg.tunnelKey, msg.frame);
        });
        fastify.log.info(`relay: multi-instance mode on (instance ${RELAY_INSTANCE_ID})`);
    }

    fastify.server.on('upgrade', (request: IncomingMessage, socket: any, head: Buffer) => {
        const url = request.url || '';
        if (url !== '/relay' && !url.startsWith('/relay?')) {
            // 非 relay 升级请求：销毁连接，避免悬空 socket
            socket.destroy();
            return;
        }
        const query = parseConnectQuery(url);
        // 客户端无法在 WS 握手里可靠携带自定义头，token 走 query（wss 加密保护）
        const token = query.token
            || (request.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
        let payload: { userId?: number | string; email?: string } | null = null;
        try {
            payload = fastify.jwt.verify(token) as any;
        } catch {
            socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
            socket.destroy();
            return;
        }
        const userId = String((payload as any)?.userId || '');
        if (!userId) {
            socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
            socket.destroy();
            return;
        }
        const email = String((payload as any)?.email || '');

        wss.handleUpgrade(request, socket, head, (ws: WebSocket) => {
            wss.emit('connection', ws, request);
            // 设备注册涉及 DB 访问：异常只影响当前连接，不能击穿进程
            handleConnection(ws, userId, email, query).catch((err: any) => {
                fastify.log.warn(`relay: connection handling failed: ${err?.message}`);
                try { ws.close(4500, 'internal error'); } catch { /* ignore */ }
            });
        });
    });

    async function handleConnection(ws: WebSocket, userId: string, email: string, query: Record<string, string>) {
        const deviceId = (query.deviceId || '').trim();
        const deviceName = (query.deviceName || '').trim();
        const platform = (query.platform || '').trim();
        const appVersion = (query.appVersion || '').trim();
        if (!deviceId) {
            ws.close(4003, 'missing deviceId');
            return;
        }

        // 多属主隧道（docs 6.4 / 14.2 A#10）：**不回收其它账号的同 deviceId 行**。
        // 桌面端本来就为每个已连接的企业源各建一条隧道，同一台电脑同时服务多个账号
        // 是产品能力；presence 与 socket 都按 (deviceId, userId) 分片，各账号只看得见、
        // 只点得开自己那条隧道。历史实现把 deviceId 当成全局唯一属主键，两条隧道互相
        // 顶替（4002 replaced）→ 桌面端 2s 一轮重连 → 「电脑在线但项目列表为空」。
        // 设备授权校验（docs 6.2/6.4）：配对 = 企业账号绑定 deviceId。
        // 首次连接自动注册（桌面端持有效企业 JWT 即视为授权）；
        // 已吊销的 deviceId 拒绝重连；重连即刷新元数据与 lastOnlineAt。
        let row = await RelayDevice.findOne({ where: { userId, deviceId } as any });
        if (!row) {
            try {
                row = await RelayDevice.create({
                    userId,
                    deviceId,
                    deviceName: deviceName || `Sally on ${deviceId.slice(0, 8)}`,
                    platform,
                    appVersion,
                    authorizedAt: new Date(),
                    lastOnlineAt: new Date(),
                } as any);
                // 审计：设备首次授权（信任关系建立，docs 6.2/11 节安全对策）
                void recordAudit({
                    email,
                    path: `/api/relay/device/${deviceId}`,
                    method: 'CONNECT',
                    body: { action: 'register-device', deviceName: row.deviceName, platform },
                });
            } catch (err: any) {
                fastify.log.warn(`relay: failed to register device ${deviceId}: ${err?.message}`);
                ws.close(4003, 'device registration failed');
                return;
            }
        } else if (row.revokedAt) {
            ws.close(4001, 'device not authorized');
            return;
        }
        try {
            await row.update({
                deviceName: deviceName || row.deviceName,
                platform: platform || row.platform,
                appVersion: appVersion || row.appVersion,
                lastOnlineAt: new Date(),
            });
        } catch (err: any) {
            fastify.log.warn(`relay: failed to refresh device ${deviceId}: ${err?.message}`);
        }

        const conn: DeviceConnection = {
            tunnelKey: tunnelKeyOf(deviceId, userId),
            deviceId,
            userId,
            email,
            deviceName: deviceName || row.deviceName || deviceId,
            platform,
            connectedAt: Date.now(),
            socket: ws,
        };

        // 同一隧道（同账号 + 同机器）的本进程旧连接：顶替并关闭旧 socket（重连竞态保护）。
        // 其它账号的隧道不在此列 —— 它们是本机并行服务的另一个云端账号，必须共存。
        // 跨进程旧连接由 presence 覆盖 + 旧进程 TTL/桌面端单连接语义自然收敛。
        const prev = deviceSockets.get(conn.tunnelKey);
        if (prev && prev !== conn) {
            deviceSockets.delete(conn.tunnelKey);
            failPendingForTunnel(conn.tunnelKey, 'device reconnected');
            try { prev.socket.close(4002, 'replaced by new connection'); } catch { /* ignore */ }
        }
        deviceSockets.set(conn.tunnelKey, conn);
        await deviceRegistry.register(presenceOf(conn));

        // 该设备在其它进程存在僵尸 presence（本进程刚接管）：无需处理，
        // register 已覆盖；其它进程持有的旧 socket 收到 close 后自行注销。

        ws.on('message', (raw: Buffer) => {
            let frame: RelayResponseFrame;
            try {
                frame = JSON.parse(raw.toString('utf-8'));
            } catch {
                return;
            }
            if (frame?.type !== 'response') return;
            const entry = pending.get(frame.reqId);
            if (entry && entry.conn === conn) {
                // 本进程发起的请求：直接进状态机
                handleResponseFrame(entry, frame);
                return;
            }
            if (registryDistributed()) {
                // 跨进程请求（调用方在别的实例）：把帧泵回 bus；无人认领的帧丢弃
                void publishResponseFrame(frame.reqId, frame).catch(() => {});
            }
        });
        ws.on('close', () => {
            clearInterval(heartbeat);
            if (deviceSockets.get(conn.tunnelKey) === conn) deviceSockets.delete(conn.tunnelKey);
            void deviceRegistry.unregister(deviceId, userId, RELAY_INSTANCE_ID);
            failPendingForTunnel(conn.tunnelKey, 'device connection closed');
            void deviceLimits.delete(conn.tunnelKey);
        });
        ws.on('error', () => { /* close 事件会随后触发 */ });

        // 心跳：30s 协议级 ping，两次无 pong 视为死连接（docs 6.2）；
        // 多实例模式同时续期 presence TTL（进程存活但链路半死时判离线）
        let isAlive = true;
        ws.on('pong', () => { isAlive = true; });
        const heartbeat = setInterval(() => {
            if (!isAlive) {
                try { ws.terminate(); } catch { /* ignore */ }
                return;
            }
            isAlive = false;
            try { ws.ping(); } catch { /* ignore */ }
            void deviceRegistry.touch(deviceId, userId, RELAY_INSTANCE_ID);
        }, HEARTBEAT_INTERVAL_MS);

        const ack = { type: 'registered', deviceId, deviceName: conn.deviceName };
        try { ws.send(JSON.stringify(ack)); } catch { /* ignore */ }
        void deviceRegistry.onlineCount().then((count) => {
            fastify.log.info({ email, deviceId }, `relay: tunnel connected (${count} tunnels online)`);
        }).catch(() => {});
    }
}

/** 该用户当前有活动隧道的 deviceId 集合（供 /devices 列表与 activity 查询使用） */
export function onlineTunnelDeviceIds(userId: string): Promise<Set<string>> {
    return deviceRegistry.onlineDeviceIds(userId);
}
