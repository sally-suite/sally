import userApi from '@api/user';

interface CacheEntry<T> {
    data: T[];
    timestamp: number;
}

/**
 * SkillCache — 技能列表缓存
 *
 * 职责：
 * 1. 缓存用户技能列表（按 type 分组），避免重复请求
 * 2. 同一时刻相同 type 的并发请求去重（只发一次请求）
 * 3. 提供 invalidate/refresh 接口，供增删操作后主动失效/刷新
 */
class SkillCache {
    private cacheMap = new Map<string, CacheEntry<any>>();
    private pendingRequests = new Map<string, Promise<any[]>>();

    /** 缓存有效期（毫秒），默认 5 分钟 */
    private ttl = 0.5 * 60 * 1000;

    constructor(ttl?: number) {
        if (ttl !== undefined) {
            this.ttl = ttl;
        }
    }

    /**
     * 获取指定类型的技能列表
     * - 缓存有效 → 直接返回缓存
     * - 缓存失效/不存在 → 发起请求，并缓存结果
     * - 同一时刻相同 type 的并发调用 → 共享同一个请求
     */
    async get(type?: string): Promise<any[]> {
        const key = type ?? '__all__';

        // 1. 缓存命中且未过期
        const entry = this.cacheMap.get(key);
        if (entry && Date.now() - entry.timestamp < this.ttl) {
            return entry.data;
        }

        // 2. 已有相同 type 的请求在进行中，复用
        if (this.pendingRequests.has(key)) {
            return this.pendingRequests.get(key)!;
        }

        // 3. 发起新请求
        const promise = userApi.getSkills(type).then((data) => {
            this.cacheMap.set(key, {
                data: data ?? [],
                timestamp: Date.now(),
            });
            this.pendingRequests.delete(key);
            return data ?? [];
        }).catch((error) => {
            this.pendingRequests.delete(key);
            throw error;
        });

        this.pendingRequests.set(key, promise);
        return promise;
    }

    /**
     * 失效指定 type 的缓存
     * 如果不传 type，则失效所有缓存
     */
    invalidate(type?: string): void {
        if (type) {
            this.cacheMap.delete(type);
        } else {
            this.cacheMap.clear();
        }
    }

    /**
     * 强制刷新指定 type 的缓存
     * 忽略 TTL，直接请求最新数据并更新缓存
     */
    async refresh(type?: string): Promise<any[]> {
        const key = type ?? '__all__';
        this.cacheMap.delete(key);
        return this.get(type);
    }

    /** 设置 TTL */
    setTTL(ttl: number): void {
        this.ttl = ttl;
    }
}

/** 全局单例 */
export const skillCache = new SkillCache();

export default SkillCache;
