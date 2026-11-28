// 部署形态（docs/移动端应用技术方案.md 12.2）：
//
// Phase 1（单实例，默认）：只启动 sally-enterprise，REDIS_URL 可不设置。
//   ⚠️ relay 依赖进程内内存注册表，此形态下 instances 必须为 1。
//
// Phase 2（多实例）：设置 REDIS_URL 后 relay presence/帧总线走 Redis，
//   sally-enterprise 可提高 instances（WS 与 REST 落任意进程均可路由）；
//   可选启动 relay-gateway 独立进程（把该 app 的 max_restarts 等视为启用，
//   并将 nginx /relay 升级请求 proxy 到 RELAY_GATEWAY_PORT=3100）。
//   注意：agent-loop 多实例同样依赖 REDIS_URL（run-bus），两者共用。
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
    // Phase 2 可选：独立 relay 网关进程。启用方式：解开注释并
    // `pm2 start ecosystem.config.js --only relay-gateway`。
    // {
    //   name: "relay-gateway",
    //   cwd: __dirname,
    //   script: "node",
    //   args: "-r dotenv/config dist/relay-gateway.js",
    //   instances: 1,
    //   exec_mode: "fork",
    //   watch: false,
    //   env: {
    //     NODE_ENV: "production",
    //     REDIS_URL: "redis://127.0.0.1:6379", // 此形态必须配置
    //     RELAY_GATEWAY_PORT: 3100,
    //   },
    // },
  ],
};
