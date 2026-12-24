import { WebSocket } from 'ws';
import { encodeBody, RelayRequestFrame, RelayResponseFrame } from './protocol';
import type { ResolvedSource } from '../service/sources';

/**
 * Relay 隧道客户端（docs 第 6.1 / 6.2 节）：
 * - 用桌面端已有的企业源凭证（sources.ts）出站 WSS 连企业服 /relay；
 * - 注册 deviceId，心跳 + 指数退避自动重连；
 * - 收到请求帧后回环调用本机 desk server（127.0.0.1:$PORT），把响应
 *   （含 SSE 流）按帧回传网关。
 * 桌面端只出站连接、不监听任何入站端口，不改变现有安全边界。
 */

const RECONNECT_BASE_MS = 2_000;
const RECONNECT_MAX_MS = 60_000;
const PING_INTERVAL_MS = 30_000;

/** 回环请求不透传的请求头（桌面端本地鉴权由其自身信任链决定，见 docs 6.3 要点 3） */
const STRIP_REQUEST_HEADERS = new Set([
    'authorization', 'cookie', 'host', 'connection', 'content-length',
    'transfer-encoding', 'accept-encoding',
]);

interface RelayDeviceIdentity {
    deviceId: string;
    deviceName: string;
    /** 「允许移动端控制」开关，默认关闭（docs 6.2 安全开关） */
    enabled: boolean;
}

export type TunnelStatus = 'connecting' | 'online' | 'offline';

export interface TunnelInfo {
    sourceId: string;
    label: string;
    baseUrl: string;
    status: TunnelStatus;
    lastError?: string;
}

export class RelayTunnel {
    private ws: WebSocket | null = null;
    private closed = false;
    private reconnectTimer: NodeJS.Timeout | null = null;
    private pingTimer: NodeJS.Timeout | null = null;
    private attempts = 0;
    status: TunnelStatus = 'offline';
    lastError: string | undefined;

    constructor(
        private readonly source: ResolvedSource,
        private readonly identity: RelayDeviceIdentity,
        private readonly loopbackOrigin: string,
    ) { }

    get sourceId(): string {
        return this.source.id;
    }

    info(): TunnelInfo {
        return {
            sourceId: this.source.id,
            label: this.source.label,
            baseUrl: this.source.baseUrl,
            status: this.status,
            lastError: this.lastError,
        };
    }

    start(): void {
        if (this.closed) return;
        this.connect();
    }

    stop(): void {
        this.closed = true;
        this.clearTimers();
        try { this.ws?.close(1000, 'client stop'); } catch { /* ignore */ }
        this.ws = null;
        this.status = 'offline';
    }

    private clearTimers() {
        if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
        if (this.pingTimer) { clearInterval(this.pingTimer); this.pingTimer = null; }
    }

    private scheduleReconnect() {
        if (this.closed) return;
        const delay = Math.min(RECONNECT_BASE_MS * Math.pow(2, this.attempts), RECONNECT_MAX_MS);
        this.attempts += 1;
        this.reconnectTimer = setTimeout(() => this.connect(), delay);
    }

    private connect(): void {
        if (this.closed) return;
        const base = this.source.baseUrl.replace(/\/+$/, '')
            .replace(/^http:\/\//i, 'ws://')
            .replace(/^https:\/\//i, 'wss://')
            // dev 环境常见坑：localhost 优先解析 IPv6 ::1，可能命中占用同端口的
            // 其他服务（如 Docker nginx），而本地 dev server 只绑 IPv4 127.0.0.1。
            // 统一规范化为 IPv4 回环地址；生产环境为真实域名不受影响。
            .replace(/^ws:\/\/localhost(:)/i, 'ws://127.0.0.1$1')
            .replace(/^wss:\/\/localhost(:)/i, 'wss://127.0.0.1$1');
        const params = new URLSearchParams({
            token: this.source.credential,
            deviceId: this.identity.deviceId,
            deviceName: this.identity.deviceName,
            platform: process.platform,
        });
        const url = `${base}/relay?${params.toString()}`;
        this.status = 'connecting';

        let ws: WebSocket;
        try {
            ws = new WebSocket(url);
        } catch (err: any) {
            this.lastError = err?.message || String(err);
            this.status = 'offline';
            this.scheduleReconnect();
            return;
        }
        this.ws = ws;

        ws.on('open', () => {
            this.attempts = 0;
            this.status = 'online';
            this.lastError = undefined;
            // 心跳：协议级 ping，保活 NAT/代理；网关侧 60s 无 pong 会判死
            this.pingTimer = setInterval(() => {
                try { ws.ping(); } catch { /* ignore */ }
            }, PING_INTERVAL_MS);
        });

        ws.on('message', (raw: Buffer) => {
            let frame: any;
            try {
                frame = JSON.parse(raw.toString('utf-8'));
            } catch {
                return;
            }
            if (frame?.type === 'request') {
                // 异步执行，不阻塞 WS 信令通道
                void this.executeLoopback(frame as RelayRequestFrame, ws);
            }
        });

        ws.on('close', () => {
            this.clearTimers();
            this.ws = null;
            if (!this.closed) {
                this.status = 'offline';
                this.scheduleReconnect();
            }
        });

        ws.on('error', (err: any) => {
            this.lastError = err?.message || String(err);
        });
    }

    /**
     * 回环执行：fetch 本机 desk server 的对应路由，逐帧回传响应。
     * 帧序：status → header → data* → end | error。
     */
    private async executeLoopback(frame: RelayRequestFrame, ws: WebSocket): Promise<void> {
        const { reqId, method, path } = frame;
        let seq = 0;
        const send = (kind: RelayResponseFrame['kind'], payload?: string) => {
            const out: RelayResponseFrame = { type: 'response', reqId, seq: seq++, kind, payload };
            try { ws.send(JSON.stringify(out)); } catch { /* 连接已断，网关会超时清理 */ }
        };

        try {
            const headers: Record<string, string> = {};
            for (const [key, value] of Object.entries(frame.headers || {})) {
                if (!STRIP_REQUEST_HEADERS.has(key.toLowerCase())) {
                    headers[key] = value;
                }
            }
            // 标记中继来源：桌面端路由可据此区分「远端控制」流量（如 LLM 走企业源）
            headers['x-relay-request'] = '1';
            // 来源企业源 id：云中转上传等回环路由用它定位本机保存的企业源凭证
            headers['x-relay-source-id'] = this.source.id;

            const body = frame.bodyBase64 ? Buffer.from(frame.bodyBase64, 'base64') : undefined;
            const resp = await fetch(`${this.loopbackOrigin}${path}`, {
                method,
                headers,
                body: body && method !== 'GET' && method !== 'HEAD' ? new Uint8Array(body) : undefined,
                // 回环目标固定为本机，禁用代理与环境变量干扰
                signal: undefined,
            } as RequestInit);

            send('status', String(resp.status));

            const respHeaders: Record<string, string> = {};
            resp.headers.forEach((value, key) => { respHeaders[key] = value; });
            send('header', Buffer.from(JSON.stringify(respHeaders), 'utf-8').toString('base64'));

            // 流式回传：SSE / 文件统一按 chunk 转发，不做缓冲聚合（docs 第 11 节）
            const reader = resp.body?.getReader();
            if (reader) {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    send('data', Buffer.from(value).toString('base64'));
                }
            }
            send('end');
        } catch (err: any) {
            send('error', Buffer.from(String(err?.message || err || 'loopback failed'), 'utf-8').toString('base64'));
        }
    }
}
