module.exports = {
  apps: [
    {
      name: "sally-enterprise",
      cwd: __dirname,
      script: "node",
      args: "-r dotenv/config dist/app.js",
      // Agent-loop run/cancel/pending state is per-process; scale HTTP with
      // sticky sessions + shared store before raising instances above 1.
      instances: 1,
      exec_mode: "fork",
      watch: false,
      env: {
        PORT: 3000,
        NODE_ENV: "production",
      },
      // NOTE: schema migration / admin seeding is NOT done at app startup.
      // Run `npm run migrate` once BEFORE `npm run start:pm2` (it is safe to
      // run while instances are up: it is guarded by a PostgreSQL advisory
      // lock). The app only verifies DB connectivity at startup.
    },
  ],
};
