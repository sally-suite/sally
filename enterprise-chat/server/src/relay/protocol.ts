/**
 * Relay 线协议（HTTP-over-WS）——企业服网关 ⇄ 桌面端隧道客户端 共用的帧定义。
 *
 * 设计约束（见 docs/移动端应用技术方案.md 第 6.3 / 12.2 节）：
 * - reqId 关联、seq 排序、幂等超时均不依赖单进程状态，网关可横向扩展；
 * - payload 一律 base64 编码传输，保证二进制（图片/PDF/文件）安全；
 * - SSE 场景 = 多个 kind:'data' 帧，网关按 seq 顺序还原为标准流回给调用方。
 */

/** 网关 → 桌面端：转发一次 HTTP 请求（桌面端回环调用本机 desk server） */
export interface RelayRequestFrame {
    type: 'request';
    reqId: string;
    method: string;
    /** 完整路径 + query，如 /api/agent-loop/run、/workspace/3/README.md */
    path: string;
    /** 需要透传的请求头（不含 Authorization / Cookie，桌面端本地鉴权由其自身信任链决定） */
    headers: Record<string, string>;
    /** 请求体（base64；GET 一般为空） */
    bodyBase64?: string;
}

/** 桌面端 → 网关：一次请求的响应帧（可多帧流式） */
export interface RelayResponseFrame {
    type: 'response';
    reqId: string;
    seq: number;
    kind: 'status' | 'header' | 'data' | 'end' | 'error';
    /** kind=status 时为数字字符串；kind=data/header 时为 base64；kind=error 时为 UTF-8 错误信息 */
    payload?: string;
}

/** 网关 → 桌面端：注册结果确认 */
export interface RelayRegisteredFrame {
    type: 'registered';
    deviceId: string;
    deviceName: string;
}

/** 调用方（企业服 REST 层）看到的最终响应 */
export interface RelayForwardResult {
    status: number;
    headers: Record<string, string>;
}

export function encodeBody(body: Buffer | string | undefined): string | undefined {
    if (body === undefined || body === null) return undefined;
    const buf = typeof body === 'string' ? Buffer.from(body, 'utf-8') : body;
    return buf.toString('base64');
}

export function decodePayload(payload: string | undefined): Buffer {
    if (!payload) return Buffer.alloc(0);
    return Buffer.from(payload, 'base64');
}
