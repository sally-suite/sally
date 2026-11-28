/**
 * Relay 线协议（HTTP-over-WS）——桌面端隧道客户端 ⇄ 企业服网关 共用的帧定义。
 * 与 enterprise-chat/server/src/relay/protocol.ts 保持一致（两端独立部署，各自持有副本）。
 */

/** 网关 → 桌面端：转发一次 HTTP 请求（桌面端回环调用本机 desk server） */
export interface RelayRequestFrame {
    type: 'request';
    reqId: string;
    method: string;
    path: string;
    headers: Record<string, string>;
    bodyBase64?: string;
}

/** 桌面端 → 网关：一次请求的响应帧（可多帧流式） */
export interface RelayResponseFrame {
    type: 'response';
    reqId: string;
    seq: number;
    kind: 'status' | 'header' | 'data' | 'end' | 'error';
    payload?: string;
}

export function encodeBody(body: Buffer | string | undefined): string | undefined {
    if (body === undefined || body === null) return undefined;
    const buf = typeof body === 'string' ? Buffer.from(body, 'utf-8') : body;
    return buf.toString('base64');
}
