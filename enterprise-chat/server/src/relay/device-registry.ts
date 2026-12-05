import Redis from 'ioredis';
import { randomUUID } from 'crypto';

/**
 * 设备注册表（docs 第 12.2 节「设计缝」之二，Phase 2 落地）：
 * - 只存 **presence 元数据**（可跨进程序列化），WS socket 留在持有连接的进程内存里；
 * - REDIS_URL 未设置 → InMemory 实现（Phase 1 单进程行为，key 无 TTL 概念）；
 * - REDIS_URL 已设置 → Redis 实现：`relay:device:{deviceId}:{userId}` 带 TTL（心跳续期），
 *   进程崩溃后 key 自然过期判离线；`relay:user:{userId}` SET 维护成员索引（成员是
 *   隧道键，不是裸 deviceId），读取时用 device key EXISTS 兜底剔除僵尸成员。
 * 接口全部异步化，调用方（gateway / routes）单双实例走同一套代码。
 *
 * **归属模型（docs 6.4 / 14.2 A#10）**：presence 的键是「隧道」= deviceId + userId，
 * 而不是 deviceId。桌面端支持同时连接多个云端账号，每个账号各建一条隧道；若按
 * deviceId 全局唯一，两条隧道会在网关侧互相顶替（4002 replaced），桌面端 2s 一轮
 * 重连，表现为「电脑在线但项目列表拿不到」。拆成隧道键后：
 * - 同一账号重复连接（进程重启/网络抖动）仍然顶替，保留重连竞态保护；
 * - 不同账号并发连接互不干扰，各自看到 Online 且能拿到自己的执行面。
 */

export const REDIS_URL = process.env.REDIS_URL || '';
/** 多实例模式是否启用（与 agent-loop run-bus 相同约定：看 REDIS_URL） */
export const registryDistributed = (): boolean => !!REDIS_URL;

/** 本进程实例标识（与 run-bus 的 INSTANCE_ID 语义一致，仅 relay 模块内使用） */
export const RELAY_INSTANCE_ID = `relay-${randomUUID()}`;

/** 设备在线 presence（不含 socket） */
export interface DevicePresence {
    deviceId: string;
    /** 企业账号 id（users.id，UUID 字符串） */
    userId: string;
    email: string;
    deviceName: string;
    platform: string;
    connectedAt: number;
    /** 持有该设备 WS 连接的进程实例 id */
    instanceId: string;
}

/**
 * 隧道键：deviceId 与 userId 均为 UUID/数字串，不含 ':'，可安全反解。
 * 网关的 socket 表、并发限制、presence 注册表统一用它做键。
 */
export const tunnelKeyOf = (deviceId: string, userId: string): string => `${deviceId}:${userId}`;

/** 从隧道键取回 deviceId（`relay:user:{userId}` 集合成员即隧道键） */
export const deviceIdOfTunnel = (key: string): string => {
    const idx = key.lastIndexOf(':');
    return idx > 0 ? key.slice(0, idx) : key;
};

export interface DeviceRegistry {
    /** 注册/覆盖该账号在该电脑上的隧道 presence；Redis 实现同时刷新 TTL */
    register(p: DevicePresence): Promise<void>;
    /** 注销；仅当 presence 仍属于同一实例时删除（重连竞态保护，对齐 Phase 1 语义） */
    unregister(deviceId: string, userId: string, instanceId: string): Promise<void>;
    /** 查询该账号在该电脑上的隧道；undefined = 该账号未连接这台电脑 */
    get(deviceId: string, userId: string): Promise<DevicePresence | undefined>;
    /** 刷新 TTL（心跳续期，仅 Redis 实现有意义） */
    touch(deviceId: string, userId: string, instanceId: string): Promise<void>;
    /** 该用户当前有活动隧道的 deviceId 集合 */
    onlineDeviceIds(userId: string): Promise<Set<string>>;
    onlineCount(): Promise<number>;
}

class InMemoryDeviceRegistry implements DeviceRegistry {
    private byTunnel = new Map<string, DevicePresence>();

    async register(p: DevicePresence): Promise<void> {
        this.byTunnel.set(tunnelKeyOf(p.deviceId, p.userId), p);
    }

    async unregister(deviceId: string, userId: string, instanceId: string): Promise<void> {
        const key = tunnelKeyOf(deviceId, userId);
        const cur = this.byTunnel.get(key);
        if (cur && cur.instanceId === instanceId) this.byTunnel.delete(key);
    }

    async get(deviceId: string, userId: string): Promise<DevicePresence | undefined> {
        return this.byTunnel.get(tunnelKeyOf(deviceId, userId));
    }

    async touch(): Promise<void> {
        // 单进程无需续期
    }

    async onlineDeviceIds(userId: string): Promise<Set<string>> {
        const ids = new Set<string>();
        for (const p of Array.from(this.byTunnel.values())) {
            if (p.userId === userId) ids.add(p.deviceId);
        }
        return ids;
    }

    async onlineCount(): Promise<number> {
        return this.byTunnel.size;
    }
}

/** presence 键 TTL：大于 30s 心跳间隔的 2 倍，两次心跳丢失即判离线 */
const PRESENCE_TTL_SECONDS = 90;
const deviceKey = (tunnelKey: string) => `relay:device:${tunnelKey}`;
const userKey = (userId: string) => `relay:user:${userId}`;

class RedisDeviceRegistry implements DeviceRegistry {
    private client: Redis;

    constructor(url: string) {
        this.client = new Redis(url, {
            maxRetriesPerRequest: 1,
            retryStrategy: (times) => Math.min(times * 500, 5000),
            lazyConnect: false,
        });
        this.client.on('error', (err) => console.warn('[relay-registry] redis error:', err?.message ?? err));
    }

    async register(p: DevicePresence): Promise<void> {
        try {
            await this.client
                .multi()
                .set(deviceKey(tunnelKeyOf(p.deviceId, p.userId)), JSON.stringify(p), 'EX', PRESENCE_TTL_SECONDS)
                .sadd(userKey(p.userId), tunnelKeyOf(p.deviceId, p.userId))
                // 用户索引集合本身不设 TTL：僵尸成员读取时由 EXISTS 兜底剔除
                .exec();
        } catch (err: any) {
            console.warn('[relay-registry] register failed:', err?.message ?? err);
        }
    }

    async unregister(deviceId: string, userId: string, instanceId: string): Promise<void> {
        const key = tunnelKeyOf(deviceId, userId);
        try {
            const raw = await this.client.get(deviceKey(key));
            let p: DevicePresence | null = null;
            try { p = raw ? JSON.parse(raw) : null; } catch { p = null; }
            // 只在还是同一实例持有时删除，避免重连后旧实例的 close 误删新 presence
            if (p && p.instanceId === instanceId) {
                await this.client.del(deviceKey(key));
                await this.client.srem(userKey(userId), key);
            }
        } catch (err: any) {
            console.warn('[relay-registry] unregister failed:', err?.message ?? err);
        }
    }

    async get(deviceId: string, userId: string): Promise<DevicePresence | undefined> {
        try {
            const raw = await this.client.get(deviceKey(tunnelKeyOf(deviceId, userId)));
            if (!raw) return undefined;
            return JSON.parse(raw) as DevicePresence;
        } catch (err: any) {
            console.warn('[relay-registry] get failed:', err?.message ?? err);
            return undefined;
        }
    }

    async touch(deviceId: string, userId: string, instanceId: string): Promise<void> {
        const key = tunnelKeyOf(deviceId, userId);
        try {
            const raw = await this.client.get(deviceKey(key));
            if (!raw) return;
            let p: DevicePresence | null = null;
            try { p = JSON.parse(raw); } catch { p = null; }
            if (p && p.instanceId === instanceId) {
                await this.client.expire(deviceKey(key), PRESENCE_TTL_SECONDS);
            }
        } catch { /* 续期失败：TTL 自然过期兜底 */ }
    }

    async onlineDeviceIds(userId: string): Promise<Set<string>> {
        try {
            const tunnels = await this.client.smembers(userKey(userId));
            if (tunnels.length === 0) return new Set();
            // 注意：Redis EXISTS 多键返回的是“存在的总数”而非逐键数组，
            // 这里必须逐键查询（单用户设备数个位数，开销可忽略）
            const flags = await Promise.all(tunnels.map((t) => this.client.exists(deviceKey(t))));
            const alive = new Set<string>();
            tunnels.forEach((t, i) => { if (flags[i]) alive.add(deviceIdOfTunnel(t)); });
            // 顺手清掉僵尸成员
            const dead = tunnels.filter((_, i) => !flags[i]);
            if (dead.length > 0) await this.client.srem(userKey(userId), ...dead).catch(() => {});
            return alive;
        } catch (err: any) {
            console.warn('[relay-registry] onlineDeviceIds failed:', err?.message ?? err);
            return new Set();
        }
    }

    async onlineCount(): Promise<number> {
        try {
            // 在线量级为数千，SCAN 计数足够
            let count = 0;
            let cursor = '0';
            do {
                const [next, keys] = await this.client.scan(cursor, 'MATCH', 'relay:device:*', 'COUNT', 200);
                cursor = next;
                count += keys.length;
            } while (cursor !== '0');
            return count;
        } catch {
            return 0;
        }
    }
}

export const deviceRegistry: DeviceRegistry = registryDistributed()
    ? new RedisDeviceRegistry(REDIS_URL)
    : new InMemoryDeviceRegistry();
