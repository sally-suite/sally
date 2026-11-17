# Sally Enterprise (私有部署版)

[English](README.en.md) | **简体中文**

Sally 企业内网私有部署版 Web Server。基于 `desk-chat/server`（桌面端 Fastify Server）改造，
采用 **Fastify + PostgreSQL + JWT**，供企业内部网部署使用。

- 服务端：Fastify 5 + TypeScript（位于 `server/`）
- 数据库：PostgreSQL 16（Docker 内置）
- 认证：JWT（管理员 + 用户注册），替代桌面端的 license / 在线激活
- 前端：复用 `server/public/sally-chat` SPA（聊天界面），管理后台位于 `web-admin/`
- 部署：Docker Compose（app + postgres + volume）

## 目录结构

```
enterprise-chat/
├── server/          # 服务端（Fastify，独立 Node 工程）
│   ├── package.json
│   ├── src/         # 服务端源码
│   ├── public/      # 静态资源（sally-chat SPA + admin/ 构建产物）
│   ├── dist/        # esbuild 打包输出
│   ├── data/        # 运行时数据（上传/项目/技能/MCP 配置）
│   └── tsconfig.json / build-bundle.mjs / ecosystem.config.js / .env(.example)
├── web-admin/       # 管理后台前端（Vite + React，构建到 server/public/admin）
├── Dockerfile
├── docker-compose.yml
└── README.md
```

> 相比线上版：**移除了**积分 / 订阅 / 订单 / 购买等 SaaS 模块。

## 快速开始（Docker）

```bash
cp .env.example .env
# 编辑 .env，设置 POSTGRES_PASSWORD / JWT_SECRET / ADMIN_EMAILS / ADMIN_PASSWORD

docker compose up -d --build
# 访问 http://localhost:3000
```

首次启动（以及每次版本更新）时，容器入口脚本会先运行数据库迁移再启动服务：
1. 连接 PostgreSQL 并同步表结构（`sequelize.sync`），全程持有 PostgreSQL advisory lock，
   多实例 / 滚动发布 / `--scale` 并发启动都不会互相冲突
2. 用 `ADMIN_EMAILS` / `ADMIN_PASSWORD` 创建初始管理员账号
   （已存在的账号不会被改动，密码不会被重置；如需强制重置，设置
   `FORCE_RESET_ADMIN_PASSWORD=true` 后重新执行迁移）

也可以单独执行迁移：`docker compose exec app node server/dist/migrate.js`

> 多实例部署（PM2 cluster / 多容器）同样适用：应用启动只做数据库连通性检查，
> 迁移和种子数据统一由 `npm run migrate`（或容器 entrypoint）执行。

## 本地开发

```bash
cd server
npm install
cp .env.example .env.local   # 修改为本机 Postgres 连接
npm run dev                  # tsx watch
```

## 常用脚本

| 命令 | 说明 |
|---|---|
| `cd server && npm run dev` | 开发模式（热重载） |
| `cd server && npm run build` | 编译 TS 到 `server/dist/` |
| `cd server && npm start` | 运行编译产物 |
| `cd server && npm run build:docker` | 构建 Docker 镜像 |
| `docker compose up -d --build` | 一键部署（在项目根目录） |

## 环境变量

见 `.env.example`，核心变量：

- `DATABASE_TYPE=postgres`（固定）
- `POSTGRES_*`：数据库连接
- `JWT_SECRET`：JWT 签名密钥（生产必填）
- `ADMIN_EMAILS` / `ADMIN_PASSWORD`：初始管理员
- `ENABLE_REGIST`：是否开放用户自助注册
- `DATA_DIR`：上传 / 项目 / 技能 / MCP 配置的数据目录
- 各家 LLM key（`OPENAI_*` / `DEEPSEEK_*` / `SILICONFLOW_*` …）：可选

### 权限模式（Agent shell）

- 权限下拉（read-only / workspace-write / full-access）默认全部可用；
  `full-access` 仅在下列条件同时满足时真正放行，否则服务端自动降级为
  `workspace-write`（逐命令审批，不影响使用）：
  1. `SHELL_ALLOW_FULL_ACCESS=true`（管理员显式开启，默认关闭）；
  2. Landlock 沙箱可用：Linux 宿主机内核 ≥ 5.13 且启用了 Landlock
     （Ubuntu 22.04 / Debian 12 / RHEL 9 默认满足）。
- 部署前可在容器内执行 `/app/server/dist/landlock-exec --probe` 预检：
  exit 0 = Landlock 可用；exit 126 = 内核不支持（将走降级路径）。
- `SHELL_LANDLOCK=off`：强制禁用沙箱（full-access 随之降级）。

## 与桌面端 / 线上版的差异

| 项 | 桌面端 server | 线上版（官方托管） | 本私有部署版 |
|---|---|---|---|
| Web 框架 | Fastify | Next.js | **Fastify** |
| 数据库 | SQLite（可切 PG） | Postgres | **Postgres** |
| 认证 | RSA license / 在线激活 | NextAuth(JWT) | **JWT（本地）** |
| 积分/订阅/购买 | 无 | 有 | **无** |
| 聊天/模型/Agent/知识库 | 有 | 有 | **有** |
| 管理后台 | 桌面端 admin | 完整 SaaS 后台 | **有（`/admin`）** |

## 管理后台

系统级管理员后台（`/admin`）：管理员登录后可管理用户、全局模型、站点配置，并查看概览统计。

- 访问：`http://<host>:<port>/admin`
- 登录：使用 `ADMIN_EMAILS` / `ADMIN_PASSWORD` 初始化的管理员账号，或在后台新增/提升的账号。
- 功能：概览（用户/管理员/会话/消息/模型统计）、用户管理（增删改、启用/禁用、设为管理员）、模型管理（全局模型 CRUD）、站点配置（站点名、域名、开放注册）。
- 接口：全部走 `/api/admin/*`，服务端对每个请求做 `isAdmin` 校验（非管理员返回 403）。
- 与 `sally-chat` 的区别：`sally-chat` 是面向普通用户的聊天 + 个人后台（配置自己的模型/记忆/插件）；`/admin` 是面向管理员的系统级管理后台，两者独立。

前端源码位于 `web-admin/`（Vite + React + TypeScript + Tailwind CSS + shadcn/ui，与 `packages/chat-list` 技术栈一致），构建产物输出到 `server/public/admin/`：

```bash
cd web-admin
npm install
npm run build   # 产出到 ../server/public/admin
```

本地开发（热更新 + 代理到后端）：

```bash
cd web-admin
npm run dev     # http://localhost:5173 ，/api 与 /auth 代理到 127.0.0.1:3100
```

## 反向代理建议

内网建议通过 Nginx/Caddy 反代并启用 HTTPS：

```nginx
server {
  listen 443 ssl;
  server_name chat.example.com;
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

（SSE 流式输出需要保持连接，请勿关闭 `Connection: upgrade` / 缓冲。）
