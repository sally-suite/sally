/**
 * node 环境下补一个最小的 window.localStorage：
 * local/local 直接读写 window.localStorage，store 模块在加载时会读取持久化字段。
 */
if (typeof window === 'undefined') {
  const storage = new Map<string, string>();
  const localStorage = {
    get length() {
      return storage.size;
    },
    key(index: number) {
      return Array.from(storage.keys())[index] ?? null;
    },
    getItem(key: string) {
      return storage.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      storage.set(key, String(value));
    },
    removeItem(key: string) {
      storage.delete(key);
    },
    clear() {
      storage.clear();
    },
  };
  Object.assign(globalThis, { window: globalThis, localStorage });
}

export {};
