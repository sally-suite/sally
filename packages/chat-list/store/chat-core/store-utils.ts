import { getLocalStore } from 'chat-list/local/local';

/** 与 React setState 一致：既可直接传值，也可传基于前值计算的更新函数 */
export type Setter<T> = (value: T | ((prev: T) => T)) => void;

export const resolveSetter = <T>(prev: T, value: T | ((prev: T) => T)): T =>
  typeof value === 'function' ? (value as (prev: T) => T)(prev) : value;

/** 读取 localStorage 中的持久化状态；未设置（null / undefined）时返回 fallback。 */
export function readPersisted<T>(key: string, fallback: T): T {
  const value = getLocalStore(key);
  return value === undefined || value === null ? fallback : (value as T);
}
