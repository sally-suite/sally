import Redis from 'ioredis';
import { REDIS_URL, RELAY_INSTANCE_ID } from './device-registry';
import type { RelayRequestFrame, RelayResponseFrame } from './protocol';

/**
 * Relay 跨进程帧总线（docs 12.2 Phase 2）：仅多实例模式（REDIS_URL 已设）启用。
 * - 命令通道 relay:cmd：调用进程把请求帧投递给「持有该设备 WS 的进程」，
 *   消息带 targetInstanceId，各进程订阅后只处理发给自己的；
 * - 响应通道 relay:resp:{reqId}：持有进程把桌面端回传的响应帧按序发布，
 *   调用进程在 forwardRequest 期间订阅并喂给本地 pending 状态机；
 * - 消息全部为小 JSON（与线协议一致）；文件字节走云中转，不经此总线。
 */

const CMD_CHANNEL = 'relay:cmd';
const respChannel = (reqId: string) => `relay:resp:${reqId}`;

export interface RelayCommandMessage {
    targetInstanceId: string;
    fromInstanceId: string;
    /** 目标隧道键（deviceId:userId，持有进程据此找到本地 socket；请求帧本身不带该字段） */
    tunnelKey: string;
    frame: RelayRequestFrame;
}

let pub: Redis | null = null;
let cmdSub: Redis | null = null;
let respSub: Redis | null = null;

/** 响应帧本地回调表：reqId → callbacks（同一 reqId 只有一个调用方，Map 足够） */
const respCallbacks = new Map<string, (frame: RelayResponseFrame) => void>();

function getPublisher(): Redis {
    if (!pub) {
        pub = new Redis(REDIS_URL, {
            maxRetriesPerRequest: 1,
            retryStrategy: (times) => Math.min(times * 500, 5000),
        });
        pub.on('error', (err) => console.warn('[relay-bus] redis pub error:', err?.message ?? err));
    }
    return pub;
}

/** 订阅 relay:cmd，把发给本实例的命令帧交给回调（gateway 注册本地 socket 后调用） */
export function startCommandListener(onFrame: (msg: RelayCommandMessage) => void): void {
    if (!REDIS_URL) return;
    if (cmdSub) return;
    cmdSub = new Redis(REDIS_URL, { maxRetriesPerRequest: 1 });
    cmdSub.on('error', (err) => console.warn('[relay-bus] redis cmd error:', err?.message ?? err));
    cmdSub.subscribe(CMD_CHANNEL).catch((err) => console.warn('[relay-bus] subscribe cmd failed:', err?.message ?? err));
    cmdSub.on('message', (_channel, raw) => {
        let msg: RelayCommandMessage;
        try {
            msg = JSON.parse(raw);
        } catch {
            return;
        }
        if (msg?.targetInstanceId !== RELAY_INSTANCE_ID) return;
        try {
            onFrame(msg);
        } catch (err: any) {
            console.warn('[relay-bus] command handler failed:', err?.message ?? err);
        }
    });
}

/** 把请求帧投递给目标实例；无人应答（目标进程已崩溃）由调用侧 header 超时兜底 */
export async function publishCommand(targetInstanceId: string, tunnelKey: string, frame: RelayRequestFrame): Promise<void> {
    const msg: RelayCommandMessage = { targetInstanceId, fromInstanceId: RELAY_INSTANCE_ID, tunnelKey, frame };
    await getPublisher().publish(CMD_CHANNEL, JSON.stringify(msg));
}

/** 把响应帧发布给调用方实例（持有设备 WS 的进程在桌面端 message 回调中调用） */
export async function publishResponseFrame(reqId: string, frame: RelayResponseFrame): Promise<void> {
    await getPublisher().publish(respChannel(reqId), JSON.stringify(frame));
}

/** 调用方订阅某 reqId 的响应帧；须先于 publishCommand 调用，避免竞态丢帧 */
export async function subscribeResponse(reqId: string, onFrame: (frame: RelayResponseFrame) => void): Promise<void> {
    if (!REDIS_URL) return;
    if (!respSub) {
        respSub = new Redis(REDIS_URL, { maxRetriesPerRequest: 1 });
        respSub.on('error', (err) => console.warn('[relay-bus] redis resp error:', err?.message ?? err));
        respSub.on('message', (channel, raw) => {
            const req = channel.slice('relay:resp:'.length);
            const cb = respCallbacks.get(req);
            if (!cb) return;
            let frame: RelayResponseFrame;
            try {
                frame = JSON.parse(raw);
            } catch {
                return;
            }
            try {
                cb(frame);
            } catch { /* 状态机内部已兜底 */ }
        });
    }
    respCallbacks.set(reqId, onFrame);
    // ioredis 会把指令排队到连接就绪后发送，subscribe 的 Promise 在 SUBSCRIBE
    // 实际往返后才 resolve —— 调用方在 publishCommand 前 await 即可保证订阅已生效
    await respSub.subscribe(respChannel(reqId));
}

/** 请求终止后释放订阅（end/error/超时/断开均须调用，防止通道泄漏） */
export async function releaseResponse(reqId: string): Promise<void> {
    if (!respSub || !respCallbacks.has(reqId)) return;
    respCallbacks.delete(reqId);
    await respSub.unsubscribe(respChannel(reqId)).catch(() => {});
}
