/**
 * node 环境下补一个最小的 window.localStorage：
 * local/local 直接读写 window.localStorage，store 模块在加载时会读取持久化字段。
 */
if (typeof window === 'undefined') {
  const createStorage = () => {
    const storage = new Map<string, string>();
    return {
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
  };
  const localStorage = createStorage();
  const sessionStorage = createStorage();
  // 部分模块在加载时会注册 window 事件（如 utils/request 的缓存失效监听）
  const addEventListener = () => {};
  const removeEventListener = () => {};
  const dispatchEvent = () => true;
  Object.assign(globalThis, {
    window: globalThis,
    localStorage,
    sessionStorage,
    addEventListener,
    removeEventListener,
    dispatchEvent,
  });
}

export {};
