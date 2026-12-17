import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const fromRoot = (p: string): string => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    // 与 tsconfig.json 的 paths、webpack alias 保持一致
    alias: [
      { find: /^@api\/(.*)$/, replacement: fromRoot('./api/$1') },
      { find: /^chat-list\/(.*)$/, replacement: fromRoot('./$1') },
    ],
  },
  test: {
    // 阶段 0 只测脱离 React 的 store 纯逻辑；组件测试阶段再引入 jsdom / Testing Library
    environment: 'node',
    include: ['**/*.test.{ts,tsx}'],
    // 兼容仓库内既有的全局 describe/it/expect 风格用例（如 group-messages-for-render.test.ts）
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
  },
});
