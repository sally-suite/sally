import { describe, expect, it } from 'vitest';
import { createStore } from 'zustand/vanilla';

/**
 * 阶段 0 基础设施冒烟：验证 vitest 可运行、zustand 可解析。
 * 后续 store 单测沿用本文件的写法（zustand store 可脱离 React 直接 getState/setState）。
 */
describe('phase0 基础设施', () => {
  it('vitest 断言可用', () => {
    expect(1 + 1).toBe(2);
  });

  it('zustand vanilla store 可创建、读取与更新', () => {
    const counter = createStore(() => ({ count: 0 }));
    expect(counter.getState().count).toBe(0);
    counter.setState({ count: 1 });
    expect(counter.getState().count).toBe(1);
  });
});
