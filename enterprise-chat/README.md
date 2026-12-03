# Sally Enterprise (私有部署版)

[English](README.en.md) | **简体中文**

Sally 企业内网私有部署版 Web Server。基于 `desk-chat/server`（桌面端 Fastify Server）改造，
采用 **Fastify + PostgreSQL + JWT**，供企业内部网部署使用。

- 服务端：Fastify 5 + TypeScript（位于 `server/`）
- 数据库：PostgreSQL 16（Docker 内置）
- 认证：JWT（管理员 + 用户注册），替代桌面端的 license / 在线激活
- 前端：复用 `server/public/sally-chat` SPA（聊天界面），管理后台位于 `web-admin/`
- 部署：Docker Compose（app + postgres + redis；可选 OnlyOffice / nginx 负载均衡）
- 已发布镜像：[sallysuite/sally-enterprise](https://hub.docker.com/r/sallysuite/sally-enterprise)（`linux/amd64`）

---

## 部署指南

### 环境要求

| 项 | 说明 |
|---|---|
| Docker | 已安装 **Docker Engine** + **Compose v2**（`docker compose version` 可用） |
| 硬件 | 建议 4 核 / 8 GB 内存 / 40 GB 磁盘（含 OnlyOffice 时） |
| 端口 | 默认 **3000**（Sally）、**8000**（OnlyOffice，启用在线编辑时） |
| 网络 | **在线部署**：能访问 Docker Hub（拉 `sallysuite/sally-enterprise` 及 `postgres` / `redis` / `nginx` / `onlyoffice` 等）。**离线部署**：不需要外网，见下文「方式四」 |

### 选哪种方式？

| 场景 | 方式 | 你需要 |
|---|---|---|
| 有网，拉代码后想**直接跑起来**（推荐） | [方式一](#方式一使用已发布镜像推荐) | Docker Hub 上的 `sallysuite/sally-enterprise` |
| 有网，并需要 **OnlyOffice 在线编辑** | [方式二](#方式二在线-docker--onlyoffice推荐生产) | 两个 compose 文件 + `.env` |
| 有网，要**改源码 / 本地构建**镜像 | [方式三](#方式三源码构建开发者) | `docker compose up -d --build` |
| **内网 / 不能拉镜像** | [方式四](#方式四纯离线交付包) | `sally-enterprise-release-*.tar.gz` + `install.sh` |

共性：无论哪种方式，都要准备 **`.env`**（数据库与 JWT 密钥、管理员账号）。在线方式用本目录的 [`.env.example`](.env.example)；离线包首次运行 `install.sh` 会自动从 `release/.env.example` 生成。

---

### 方式一：使用已发布镜像（推荐）

适合：拉取代码后**直接运行**，不需要本地构建。app 镜像已发布到
[sallysuite/sally-enterprise](https://hub.docker.com/r/sallysuite/sally-enterprise)。

```bash
cd enterprise-chat
cp .env.example .env
```

编辑 `.env`，至少修改：

- `POSTGRES_PASSWORD`、`JWT_SECRET`、`ADMIN_PASSWORD`（生产勿用默认值）
- `ADMIN_EMAILS`（管理员邮箱）
- 若需 OnlyOffice，同步改 `ONLYOFFICE_JWT_SECRET`（与方式二一致）

`.env.example` 默认已指定 `SALLY_IMAGE=sallysuite/sally-enterprise:latest`；如需固定版本，改成 `sallysuite/sally-enterprise:v1.1.12`。

**拉镜像并启动：**

```bash
docker compose pull app
docker compose up -d --no-build
```

- 浏览器访问：`http://<主机 IP 或 localhost>:3000`（产品入口页，无需登录）
- 使用文档：`http://<主机>:3000/docs/`（VitePress，无需登录）
- 用户工作台：`http://<主机>:3000/chat`
- 管理后台：`http://<主机>:3000/admin`（账号见 `.env`）

> **必须带 `--no-build`**，也不要使用 `docker compose up -d --build`。[`docker-compose.yml`](docker-compose.yml) 同时带有 `build:` 段，省略 `--no-build` 时 Compose 在本地无镜像（或拉取失败）后会**回退到源码构建**，而不是使用已发布镜像。

**升级 / 重启：**

```bash
docker compose pull app
docker compose up -d --no-build
```

数据保存在 `app-data` / `pg-data` / `redis-data` 卷中，重新拉镜像不会丢数据。

```bash
docker compose down          # 停止（保留数据卷）
docker compose logs -f app   # 查看应用日志
```

> 当前 [`docker-compose.yml`](docker-compose.yml) 通过 **nginx** 对外暴露 `PORT`（默认 3000），app 不直接映射宿主机端口，便于日后 `docker compose up -d --scale app=N` 扩容。
> 已发布镜像只提供 `linux/amd64`；ARM 服务器请用方式三本地构建，或索取 arm64 离线包。

---

### 方式二：在线 Docker + OnlyOffice（推荐生产）

适合：需要 **Word/Excel/PPT 在线协同编辑**。在方式一基础上叠加 [`docker-compose.onlyoffice.yml`](docker-compose.onlyoffice.yml)。

```bash
cd enterprise-chat
cp .env.example .env
# 编辑 .env：密钥 + ADMIN_* +（建议）ONLYOFFICE_JWT_SECRET
docker compose -f docker-compose.yml -f docker-compose.onlyoffice.yml pull app
docker compose -f docker-compose.yml -f docker-compose.onlyoffice.yml up -d --no-build
```

| 地址 | 说明 |
|---|---|
| `http://<主机>:3000` | 产品入口（介绍 + 用户/管理员入口） |
| `http://<主机>:3000/docs/` | 使用文档（VitePress） |
| `http://<主机>:3000/chat` | 用户工作台 |
| `http://<主机>:3000/admin` | 管理后台 |
| `http://<主机>:8000/welcome/` | OnlyOffice Document Server |

部署到服务器后，把 `.env` 里的 **`ONLYOFFICE_URL`** 改成用户浏览器能访问的 Document Server 地址（例如 `http://<内网 IP>:8000`，**不要**尾斜杠）。`DOMAIN_NAME` 填 Sally 站点地址。

- OnlyOffice Document Server 默认使用**开源社区版** `onlyoffice/documentserver:latest`（`ONLYOFFICE_EDITION=community`，无需 license，AI 侧边栏走插件模式）；开发者版可改 `.env` 中 **`ONLYOFFICE_IMAGE=onlyoffice/documentserver-de:latest`** 与 **`ONLYOFFICE_EDITION=developer`** 并挂载 **license.lic**，详见 [OnlyOffice Docker 说明](docs/ONLYOFFICE-DOCKER.md)。
- 客户**已有**独立 Document Server 时，不要叠加 `docker-compose.onlyoffice.yml`，在管理后台 **OnlyOffice 集成** 里配置企业版地址即可。
- `postgres`、`redis`、`nginx`、`onlyoffice` 仍从 Registry 拉取（需能访问对应仓库）；**只有 `sally-enterprise` 是已发布的应用镜像**。

---

### 方式三：源码构建（开发者）

适合：克隆了 monorepo 且**修改了代码**，需要自己构建镜像。

```bash
cd enterprise-chat
cp .env.example .env    # 同上，修改密钥与管理员账号
docker compose up -d --build
```

`--build` 会用源码重新构建，并把结果打成本地 `sallysuite/sally-enterprise:latest`（覆盖从 Hub 拉取的同名镜像）。含 OnlyOffice 的一键构建启动脚本为 [`scripts/up-onlyoffice-stack.sh`](scripts/up-onlyoffice-stack.sh)（内部同样是 `up -d --build`，仅适合源码构建场景）。

维护者构建并发布新版本：

```bash
docker tag sally-enterprise:v1.1.12 sallysuite/sally-enterprise:v1.1.12
docker tag sally-enterprise:v1.1.12 sallysuite/sally-enterprise:latest
docker push sallysuite/sally-enterprise:v1.1.12
docker push sallysuite/sally-enterprise:latest
```

---

### 方式四：纯离线交付包

适合：**不能访问 Docker Hub** 的内网服务器，只有 Docker 环境。

1. 从发布方获取 `sally-enterprise-release-vX.Y.Z.tar.gz`（内含 **4 个镜像 tar**：app、postgres、redis、onlyoffice）。
2. 拷到服务器并解压：

```bash
tar xzf sally-enterprise-release-v1.1.10.tar.gz
cd release
chmod +x *.sh
./install.sh
```

脚本会：校验 4 个 tar → `docker load` → 生成 `.env` 随机密钥 → `docker compose up -d --pull never` → 健康检查。

详细说明（升级 / 备份 / FAQ）：**[release/README.md](release/README.md)**（英文：[release/README.en.md](release/README.en.md)）。

发布方在本机构建离线包（需有网）：

```bash
cd enterprise-chat
npm run build:amd64 -- 1.1.10    # x86_64 服务器
# 或 PROFILE=arm64 npm run build -- 1.1.10
```

产物：`sally-enterprise-release-v1.1.10.tar.gz` 与 `release/images/*.tar`。

> 离线包使用 [`release/docker-compose.yml`](release/docker-compose.yml)：**无 nginx**，app 直接映射 `3000`；`pull_policy: never`，不会尝试拉远程镜像。

---

### 启动后检查

```bash
curl -fsS http://127.0.0.1:3000/health   # 应返回成功
docker compose ps                         # 或离线目录下同样命令
```

| 问题 | 处理 |
|---|---|
| 端口被占用 | 改 `.env` 的 `PORT`（在线 compose 为 nginx 入口；离线 compose 为 app 端口） |
| 流式聊天卡住（前面还有一层 Nginx/HTTPS） | 保留 `Upgrade` / `Connection`，关闭 `proxy_buffering`（见下文 [反向代理建议](#反向代理建议)） |
| OnlyOffice 编辑器空白 | 检查 `ONLYOFFICE_URL` 是否浏览器可达；JWT 是否与 DS 一致 |
| 离线安装报缺 redis tar | 重新向发布方索取含 **4 个** 镜像的完整包 |

首次启动会跑数据库迁移并创建 `ADMIN_EMAILS` / `ADMIN_PASSWORD` 管理员；已存在用户不会被重置密码（除非设置 `FORCE_RESET_ADMIN_PASSWORD=true`）。单独执行迁移：`docker compose exec app node server/dist/migrate.js`。

---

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
├── web-admin/       # 管理后台 + 产品入口页（构建到 server/public/admin、welcome）
├── docs-site/       # VitePress 文档站（构建到 server/public/docs，对外 /docs/）
├── Dockerfile
├── docker-compose.yml          # 在线：app + postgres + redis + nginx
├── docker-compose.onlyoffice.yml
├── release/                    # 离线交付（compose / install.sh / 镜像 tar）
└── README.md
```

> 相比线上版：**移除了**积分 / 订阅 / 订单 / 购买等 SaaS 模块。部署步骤见上文 **[部署指南](#部署指南)**。

## 本地开发（不用 Docker）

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
| `docker compose pull app && docker compose up -d --no-build` | 使用已发布镜像启动 / 升级 |
| `docker compose up -d --build` | 源码构建并启动 |
| `docker compose -f docker-compose.yml -f docker-compose.onlyoffice.yml up -d --build` | 源码构建完整栈（含 OnlyOffice） |
| `cd release && ./install.sh` | 离线内网一键安装 |
| `npm run build:amd64 -- <版本>` | 发布方打离线交付包 |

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

文档站（VitePress）：

```bash
cd docs-site
npm install && npm run dev    # 本地预览；npm run build → server/public/docs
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
