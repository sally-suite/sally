/**
 * 桌面端只读高频接口：in-flight 合并 + 短 TTL（启动期防重复扇出）。
 * 仅由 request.desk 对白名单路径启用。
 * 不走缓存：RequestConfig.readCache === false（invalidate + cachedReadOnlyRequest({ force })）.
 */

interface CacheEntry {
  expiresAt: number;
  data?: unknown;
  inflight?: Promise<unknown>;
}

const store = new Map<string, CacheEntry>();

/** 路径 → TTL（毫秒） */
export const DESK_READ_CACHE_TTL: Record<string, number> = {
  '/api/project/get_projects': 5_000,
  '/api/models/get_models': 15_000,
};

export function readOnlyCachePath(url: string): string | null {
  const path = (url || '').replace(/^https?:\/\/[^/]+/i, '').split('?')[0];
  return Object.prototype.hasOwnProperty.call(DESK_READ_CACHE_TTL, path) ? path : null;
}

export function ttlForReadOnlyPath(path: string): number {
  return DESK_READ_CACHE_TTL[path] ?? 0;
}

export function clearReadOnlyRequestCache(): void {
  store.clear();
}

/** 删除 key 中含某路径片段的缓存（写操作后失效项目列表等） */
export function invalidateReadOnlyRequestCache(pathFragment?: string): void {
  if (!pathFragment) {
    clearReadOnlyRequestCache();
    return;
  }
  for (const key of store.keys()) {
    if (key.includes(pathFragment)) store.delete(key);
  }
}

export async function cachedReadOnlyRequest<T>(
  key: string,
  ttlMs: number,
  factory: () => Promise<T>,
  options?: { force?: boolean },
): Promise<T> {
  const now = Date.now();
  const entry = store.get(key);

  if (!options?.force && entry?.data !== undefined && entry.expiresAt > now) {
    return entry.data as T;
  }
  if (entry?.inflight) {
    return entry.inflight as Promise<T>;
  }

  const inflight = factory().then(
    (data) => {
      store.set(key, { expiresAt: Date.now() + ttlMs, data });
      return data;
    },
    (err) => {
      const cur = store.get(key);
      if (cur?.inflight === inflight) store.delete(key);
      throw err;
    },
  );
  store.set(key, { expiresAt: 0, inflight });
  return inflight as Promise<T>;
}

if (typeof window !== 'undefined') {
  const onSourcesChanged = () => clearReadOnlyRequestCache();
  window.addEventListener('remote_sources_changed', onSourcesChanged);
}