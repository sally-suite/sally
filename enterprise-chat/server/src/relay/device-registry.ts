import Redis from 'ioredis';
import { randomUUID } from 'crypto';

/**
 * 设备注册表（docs 第 12.2 节「设计缝」之二，Phase 2 落地）：
 * - 只存 **presence 元数据**（可跨进程序列化），WS socket 留在持有连接的进程内存里；
 * - REDIS_URL 未设置 → InMemory 实现（Phase 1 单进程行为，key 无 TTL 概念）；
 * - REDIS_URL 已设置 → Redis 实现：`relay:device:{deviceId}` 带 TTL（心跳续期），
 *   进程崩溃后 key 自然过期判离线；`relay:user:{userId}` SET 维护成员索引，
 *   读取时用 device key EXISTS 兜底剔除僵尸成员。
 * 接口全部异步化，调用方（gateway / routes）单双实例走同一套代码。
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

export interface DeviceRegistry {
    /** 注册/覆盖 presence；Redis 实现同时刷新 TTL */
    register(p: DevicePresence): Promise<void>;
    /** 注销；仅当 presence 仍属于同一实例时删除（重连竞态保护，对齐 Phase 1 语义） */
    unregister(deviceId: string, instanceId: string): Promise<void>;
    /** 查询 presence；undefined = 不在线 */
    get(deviceId: string): Promise<DevicePresence | undefined>;
    /** 刷新 TTL（心跳续期，仅 Redis 实现有意义） */
    touch(deviceId: string, instanceId: string): Promise<void>;
    /** 该用户当前在线的 deviceId 集合 */
    onlineDeviceIds(userId: string): Promise<Set<string>>;
    onlineCount(): Promise<number>;
}

class InMemoryDeviceRegistry implements DeviceRegistry {
    private byDevice = new Map<string, DevicePresence>();

    async register(p: DevicePresence): Promise<void> {
        this.byDevice.set(p.deviceId, p);
    }

    async unregister(deviceId: string, instanceId: string): Promise<void> {
        const cur = this.byDevice.get(deviceId);
        if (cur && cur.instanceId === instanceId) this.byDevice.delete(deviceId);
    }

    async get(deviceId: string): Promise<DevicePresence | undefined> {
        return this.byDevice.get(deviceId);
    }

    async touch(): Promise<void> {
        // 单进程无需续期
    }

    async onlineDeviceIds(userId: string): Promise<Set<string>> {
        const ids = new Set<string>();
        for (const [deviceId, p] of this.byDevice) {
            if (p.userId === userId) ids.add(deviceId);
        }
        return ids;
    }

    async onlineCount(): Promise<number> {
        return this.byDevice.size;
    }
}

/** presence 键 TTL：大于 30s 心跳间隔的 2 倍，两次心跳丢失即判离线 */
const PRESENCE_TTL_SECONDS = 90;
const deviceKey = (deviceId: string) => `relay:device:${deviceId}`;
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
                .set(deviceKey(p.deviceId), JSON.stringify(p), 'EX', PRESENCE_TTL_SECONDS)
                .sadd(userKey(p.userId), p.deviceId)
                // 用户索引集合本身不设 TTL：僵尸成员读取时由 EXISTS 兜底剔除
                .exec();
        } catch (err: any) {
            console.warn('[relay-registry] register failed:', err?.message ?? err);
        }
    }

    async unregister(deviceId: string, instanceId: string): Promise<void> {
        try {
            const raw = await this.client.get(deviceKey(deviceId));
            let p: DevicePresence | null = null;
            try { p = raw ? JSON.parse(raw) : null; } catch { p = null; }
            // 只在还是同一实例持有时删除，避免重连后旧实例的 close 误删新 presence
            if (p && p.instanceId === instanceId) {
                await this.client.del(deviceKey(deviceId));
                await this.client.srem(userKey(p.userId), deviceId);
            }
        } catch (err: any) {
            console.warn('[relay-registry] unregister failed:', err?.message ?? err);
        }
    }

    async get(deviceId: string): Promise<DevicePresence | undefined> {
        try {
            const raw = await this.client.get(deviceKey(deviceId));
            if (!raw) return undefined;
            return JSON.parse(raw) as DevicePresence;
        } catch (err: any) {
            console.warn('[relay-registry] get failed:', err?.message ?? err);
            return undefined;
        }
    }

    async touch(deviceId: string, instanceId: string): Promise<void> {
        try {
            const raw = await this.client.get(deviceKey(deviceId));
            if (!raw) return;
            let p: DevicePresence | null = null;
            try { p = JSON.parse(raw); } catch { p = null; }
            if (p && p.instanceId === instanceId) {
                await this.client.expire(deviceKey(deviceId), PRESENCE_TTL_SECONDS);
            }
        } catch { /* 续期失败：TTL 自然过期兜底 */ }
    }

    async onlineDeviceIds(userId: string): Promise<Set<string>> {
        try {
            const ids = await this.client.smembers(userKey(userId));
            if (ids.length === 0) return new Set();
            // 注意：Redis EXISTS 多键返回的是“存在的总数”而非逐键数组，
            // 这里必须逐键查询（单用户设备数个位数，开销可忽略）
            const flags = await Promise.all(ids.map((id) => this.client.exists(deviceKey(id))));
            const alive = new Set<string>();
            ids.forEach((id, i) => { if (flags[i]) alive.add(id); });
            // 顺手清掉僵尸成员
            const dead = ids.filter((_, i) => !flags[i]);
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
