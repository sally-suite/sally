import userApi from '@api/user';

interface CacheEntry<T> {
    data: T[];
    timestamp: number;
}

/**
 * SkillCache — cached user skill lists.
 *
 * Responsibilities:
 * 1. Cache skills grouped by type to avoid duplicate requests
 * 2. Deduplicate concurrent requests for the same type (single in-flight request)
 * 3. Expose invalidate/refresh after create/delete operations
 */
class SkillCache {
    private cacheMap = new Map<string, CacheEntry<any>>();
    private pendingRequests = new Map<string, Promise<any[]>>();

    /** Cache TTL in milliseconds (default 5 minutes) */
    private ttl = 0.5 * 60 * 1000;

    constructor(ttl?: number) {
        if (ttl !== undefined) {
            this.ttl = ttl;
        }
    }

    /**
     * Fetch skills for a type.
     * - Valid cache → return cached data
     * - Missing/expired → fetch and cache
     * - Concurrent calls for the same type → share one request
     */
    async get(type?: string): Promise<any[]> {
        const key = type ?? '__all__';

        // 1. Cache hit and not expired
        const entry = this.cacheMap.get(key);
        if (entry && Date.now() - entry.timestamp < this.ttl) {
            return entry.data;
        }

        // 2. Reuse in-flight request for this type
        if (this.pendingRequests.has(key)) {
            return this.pendingRequests.get(key)!;
        }

        // 3. Start a new request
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
     * Invalidate cache for a type, or all types when omitted.
     */
    invalidate(type?: string): void {
        if (type) {
            this.cacheMap.delete(type);
        } else {
            this.cacheMap.clear();
        }
    }

    /**
     * Force-refresh a type: ignore TTL, fetch latest, update cache.
     */
    async refresh(type?: string): Promise<any[]> {
        const key = type ?? '__all__';
        this.cacheMap.delete(key);
        return this.get(type);
    }

    /** Set TTL */
    setTTL(ttl: number): void {
        this.ttl = ttl;
    }
}

/** Global singleton */
export const skillCache = new SkillCache();

export default SkillCache;
