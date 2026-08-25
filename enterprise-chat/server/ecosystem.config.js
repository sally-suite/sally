module.exports = {
  apps: [
    {
      name: "sally-enterprise",
      cwd: __dirname,
      script: "node",
      args: "-r dotenv/config dist/app.js",
      instances: "max",
      exec_mode: "cluster",
      watch: false,
      env: {
        PORT: 3000,
        NODE_ENV: "production",
      },
    },
  ],
};
