// 部署形态（docs/移动端应用技术方案.md 12.2）：
//
// Phase 1（单实例，默认）：只启动 sally-enterprise，REDIS_URL 可不设置。
//   pm2 start ecosystem.config.js
//   ⚠️ relay 依赖进程内内存注册表，此形态下 instances 必须为 1。
//
// Phase 2（多实例）：设置 REDIS_URL 后 relay presence/帧总线走 Redis，
//   sally-enterprise 可提高 instances（WS 与 REST 落任意进程均可路由）。
//   注意：agent-loop 多实例同样依赖 REDIS_URL（run-bus），两者共用。
//
// Phase 2 可选（独立网关进程）：relay-gateway 的开关是环境变量而非注释——
//   RELAY_GATEWAY_ENABLED=1 pm2 start ecosystem.config.js --only relay-gateway
//   RELAY_GATEWAY_ENABLED=1 pm2 start ecosystem.config.js        # 两个一起起
//   未设置该变量时 apps 里只有 sally-enterprise，`pm2 restart all` 不会误起
//   一个「没有 Redis 的孤儿网关」。启用后还要把 nginx `location = /relay`
//   的 $relay_upstream 改指 http://127.0.0.1:3100（见 enterprise-chat/nginx.conf）。
//   REDIS_URL 必须写在 server/.env 里：本文件刻意不在 env 块写它——PM2 的 env
//   先于 dotenv 注入，而 dotenv 默认不覆盖已存在的变量，写死会让 .env 静默失效。
const relayGatewayEnabled = process.env.RELAY_GATEWAY_ENABLED === "1";

/**
 * 独立 relay 网关进程（src/relay-gateway.ts）：只承载桌面端 /relay WS 长连接 +
 * 帧转发 + 设备授权行读写；`/api/relay/*` REST 仍在 sally-enterprise 上。
 * 未配 REDIS_URL 时本进程与业务进程各持一套内存注册表（设备互不可见），
 * 因此该形态只在 Phase 2 使用。
 */
const relayGateway = {
  name: "relay-gateway",
  cwd: __dirname,
  script: "node",
  args: "-r dotenv/config dist/relay-gateway.js",
  instances: 1,
  exec_mode: "fork",
  watch: false,
  env: {
    NODE_ENV: "production",
    // 只监听回环：由同机 nginx 反代 /relay，3100 不得直接暴露到公网。
    HOST: "127.0.0.1",
    RELAY_GATEWAY_PORT: 3100,
  },
};

module.exports = {
  apps: [
    {
      name: "sally-enterprise",
      cwd: __dirname,
      script: "node",
      args: "-r dotenv/config dist/app.js",
      // 单实例（Phase 1）：instances 必须为 1。
      // 多实例（Phase 2）：确认 .env 已配 REDIS_URL 后再上调 instances。
      instances: 1,
      exec_mode: "fork",
      watch: false,
      env: {
        PORT: 3000,
        NODE_ENV: "production",
        // REDIS_URL: "redis://127.0.0.1:6379", // 多实例必填
      },
      // NOTE: schema migration / admin seeding is NOT done at app startup.
      // Run `npm run migrate` once BEFORE `npm run start:pm2` (it is safe to
      // run while instances are up: it is guarded by a PostgreSQL advisory
      // lock). The app only verifies DB connectivity at startup.
    },
    ...(relayGatewayEnabled ? [relayGateway] : []),
  ],
};
