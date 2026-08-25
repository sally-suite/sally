# CLAUDE.md — enterprise-chat（Sally Enterprise 私有部署版）

> 本文件给 LLM（Claude Code 等）提供 `enterprise-chat/` 的整体架构、数据模型、关键概念、目录约定与常用命令，读一次即可建立全局认知。内容基于源码归纳，若与代码不一致以源码为准。

---

## 1. 项目是什么

**enterprise-chat** 是 **mate-chat（SALLY SUITE）的企业内网私有部署版**。它把整个 Agent 驱动办公套件体系（Word/Excel/PPT/Outlook/WPS/OnlyOffice 等平台插件 + 聊天式 Agent）以一个**自托管 Web Server** 的形式部署到企业内网，剥离了线上版的积分 / 订阅 / 订单 / 购买等 SaaS 模块。

架构一句话：**前端各平台插件（见仓库根目录的 `CLAUDE.md`）→ 本服务端（Fastify + PostgreSQL）→ 任意 OpenAI 兼容的模型**。

```
┌────────────────────────────────────────────────────────────┐
│ 前端（各平台宿主 / sally-chat SPA / web-admin）              │
│   - 平台插件构建产物发布到 server/public/（only-chat、        │
│     sally-chat 等），sally-chat 为聊天 SPA                   │
│   - web-admin 是管理员后台（构建到 server/public/admin/）     │
├────────────────────────────────────────────────────────────┤
│ enterprise-chat/server（本仓库后端，Fastify 5 + PostgreSQL）  │
│   - /api/* 接口（聊天代理、用户、Agent、模型、会话、MCP、wiki）│
│   - /chat_proxy 模型代理（OpenAI 兼容）                       │
│   - /auth/* JWT 认证，/admin/* 管理员接口                     │
│   - 静态托管 server/public/，SSE 流式输出                     │
├────────────────────────────────────────────────────────────┤
│ 模型层：OpenAI 兼容 / OpenAI / Anthropic / Gemini 等          │
│   通过 user_models(user_providers) 配置的 baseUrl + apiKey    │
└────────────────────────────────────────────────────────────┘
```

---

## 2. 仓库布局

```
enterprise-chat/
├── server/              # 服务端（Fastify，独立 Node 工程，主包 sally-enterprise）
│   ├── package.json
│   ├── src/             # 服务端源码（TS）
│   │   ├── app.ts       # 入口：Fastify 组装 / 插件 / 路由 / 静态托管 / SPA fallback
│   │   ├── plugins/     # auth（JWT）、database（表同步）
│   │   ├── routes/      # 所有 /api 路由
│   │   ├── models/      # Sequelize 数据模型（表定义）
│   │   ├── service/     # 业务逻辑（local-auth、model、openai、search、wiki 等）
│   │   ├── llm/         # 模型代理实现（chat_proxy / chat_openai / model-config / image_deepbricks）
│   │   ├── lib/         # mcp-gateway（MCP 网关管理）
│   │   ├── services/    # wiki 子服务（文件解析、任务队列、llm-client、wiki-manager）
│   │   ├── builtin-mcp/ # 内置 MCP：paper-search、zotero
│   │   ├── constants/   # 环境变量 / 常量（site、db、llm、llm-model、paths、auth 等）
│   │   ├── types/       # 共享类型（chat、llm、search 等）
│   │   └── utils/       # cors、文件工具、parse-word、ooxml-to-latex 等
│   ├── public/          # 静态资源：sally-chat SPA + admin/（web-admin 构建产物）+ 各插件产物
│   ├── dist/            # esbuild 打包输出（build-bundle.mjs）
│   ├── data/            # 运行时数据目录（uploads/projects/skills/memories/config）
│   ├── build-bundle.mjs # esbuild 单文件打包脚本
│   └── ecosystem.config.js  # pm2 集群配置
├── web-admin/           # 管理员后台前端（Vite + React + TS + Tailwind + shadcn/ui）
│   └── src/             # api / components / constants / layouts / pages / types
├── Dockerfile           # 多阶段构建（builder 编译 → runner 运行）
├── docker-compose.yml   # app + postgres + volume
├── .env.example         # 环境变量模板
└── README.md
```

> 注意：`server/public/`、`server/dist/`、`server/data/` 下都是构建产物 / 运行时数据，搜索源码时跳过。

---

## 3. 服务端 `server/`（最重要）

技术栈：**Fastify 5 + TypeScript + PostgreSQL（仅 postgres）+ Sequelize + JWT + OpenAI SDK**。

### 3.1 启动链路 `src/app.ts`

1. `config()` 读 `.env` → 创建 Fastify 实例（`bodyLimit` 50MB）。
2. 注册插件：`@fastify/cors`（`origin: true`）、`@fastify/formbody`、`@fastify/multipart`（50MB）、`@fastify/static`（root=`public/`，prefix=`/`）。
3. `preHandler` 钩子：POST/PUT 的 body 为空 JSON → `{}`；字符串 body 尝试 `JSON.parse`。
4. `initDatabase()` → `sync(false)`（`sequelize.sync({ alter: true })`）；`seedAdminUsers()` 用 `ADMIN_EMAILS`/`ADMIN_PASSWORD` 建初始管理员。
5. 注册 `authPlugin`（JWT 校验）→ `authRoutes`（prefix `/auth`）→ `registerRoutes`（prefix `/api`）。
6. `/` 返回 `sally-chat/sally-chat/index.html`；`/admin/` 返回 `admin/index.html`（存在时）；其余非 `/api/*` 路径 SPA fallback 到 sally-chat。
7. `GET /api/server-config`（暴露 `serverUrl`）、`GET /health`。

### 3.2 认证 `plugins/auth.ts` + `routes/auth.ts`

- JWT 用 `@fastify/jwt`，secret=`JWT_SECRET`，默认 30 天过期；同时支持 `Authorization: Bearer` 头和 `enterprise-auth` cookie。
- 全局 `preHandler`：仅对 `/api/*` 强制鉴权；`/api/auth/`、`/api/version`、`/api/server-config` 公开。JWT 解码后写入 `request.userEmail / userVersion / isAdmin`。
- 辅助函数：`getUserEmail`、`getUser`、`isAdminUser`、`requireAdmin`（403）。
- 登录：`POST /auth/login`（本地邮箱+密码，bcrypt 校验）签发 JWT 并种 cookie；`POST /auth/register`（受 `ENABLE_REGIST` 控制，密码≥6位）；`GET /auth/status`（兼容 sally-chat）；`POST /auth/logout`；`POST /auth/activate` 为兼容空实现（自托管无需激活）。

### 3.3 路由注册 `routes/index.ts`（prefix `/api`）

| 路由文件 | 前缀 | 职责 |
| --- | --- | --- |
| `auth.ts` | `/auth` | 登录 / 注册 / 状态 / 登出 |
| `regist.ts` | `/regist` | 按邮箱注册用户 |
| `message.ts` | `/message` | 会话列表 / 消息列表 / 发送消息（`conversations`+`messages` 表） |
| `models.ts` | `/models` | 模型 / Provider CRUD、从 Provider 拉取模型列表（`user_models`+`user_providers`） |
| `agent.ts` | `/agent` | 自定义 Agent CRUD（`agents` 表） |
| `bookmark.ts` | `/bookmark` | 书签 |
| `plans.ts` | `/plans` | 计划（表存在但自托管基本为空实现） |
| `project.ts` | `/project` | 项目 CRUD（`projects` 表） |
| `prompts.ts` | `/prompts` | 提示词（`user_prompts`） |
| `user.ts` | `/user` | check_state、月度配额（空）、记忆（`memories/*.json`）、技能（`skills/*/SKILL.md`） |
| `images.ts` | `/images` | 图片生成 / 代理 |
| `file.ts` | `/file` | 本地文件系统操作（open/list/read/write/...） |
| `sally-file.ts` | `/sally-file` | 精简文件操作 |
| `admin.ts` + `admin-users.ts` | `/admin` | 管理员后台（见 §5） |
| `cli.ts` | `/cli` | 执行 shell 命令（带危险命令黑名单） |
| `office-addin.ts` | `/` | Office 插件安装 / manifest |
| `wps-addin.ts` | `/` | WPS 插件安装 / jsplugins.xml |
| `onlyoffice-addin.ts` | `/` | OnlyOffice 插件下载 |
| `pandoc.ts` | `/pandoc` | 文档转换 |
| `access-key.ts` | `/access-key` | 访问密钥 |
| `chat-proxy.ts` | `/` | **模型代理（核心，见 §4）** |
| `mcp-gateway.ts` | `/mcp-gateway` | MCP 网关（JSON-RPC） |
| `history.ts` | `/history` | 会话持久化（`sessions` 表，树形/记忆/置顶） |
| `wiki.ts` | `/wiki` | 知识库（init/ingest/search/synthesis/export...） |
| `skillhub.ts` | `/skillhub` | 技能市场 |
| `version.ts` | `/version` | 版本信息 |

约定：几乎所有接口都同时实现 `POST` 和 `GET` 两个版本（GET 为空壳），返回统一信封 `{ code, data, message }`，`code === 0` 表示成功。



### 3.4 数据模型 `models/`（Sequelize）

`models/db.ts` 创建 Sequelize 实例（`DATABASE_TYPE` 必须为 `postgres`；`POSTGRES_SSL=true` 时开启 SSL）。`models/sync.ts` 汇总所有表并 `sync({ alter: true })`（启动时自动建表/改表，会清理 `_backup` 残留表）。注意 `conversations`、`messages`、`user_plans` 等虽然定义了模型但**未在 sync.ts 中导入**（表不会自动创建）。

| 模型文件 | 表名 | 关键字段 |
| --- | --- | --- |
| `users.ts` | `users` | id(UUID) / email(unique) / passwordHash / name / image / isAdmin / enabled / registrationDate |
| `user_models.ts` | `user_models` | id / email / provider / model / baseUrl / apiKey —— **模型与 provider 的对应关系** |
| `user_providers.ts` | `user_providers` | id / email / name / baseUrl / apiKey —— **供应商（baseUrl + apiKey）** |
| `agents.ts` | `agents` | 自定义 Agent：type/avatar/name/description/instruction/introduce/tools/agents/visibility/status/version/owner ... |
| `sessions.ts` | `sessions` | 会话持久化：email/agent/model/input/messages(TEXT JSON)/memory/images/tasks/projectId/pinned/tree |
| `conversations.ts` | `conversations` | conversationId / conversationName / createdBy / creationDate（未 sync） |
| `messages.ts` | `messages` | conversationId / senderId / receiverId / content / agent / model / timestamp（未 sync） |
| `projects.ts` | `projects` | 项目 |
| `user_prompts.ts` | `user_prompts` | 用户提示词 |
| `user_skills.ts` | `user_skills` | 用户技能（也有文件形式 `skills/*/SKILL.md`） |
| `bookmarks.ts` | `bookmarks` | 书签 |
| `config.ts` | `configs` | name(unique) / value —— 站点配置（admin 读写） |
| `access_key.ts` | `access_keys` | 访问密钥 |
| `user_agents.ts` | `user_agents` | 用户-Agent 关系（userId/agentId/role） |
| `user_tools.ts` | `user_tools` | 用户工具 |
| `user_points.ts` | `user_points` | 积分（自托管不使用） |
| `user_plans.ts` | `user_plans` | 套餐（自托管不使用，未 sync） |
| `agent_store.ts` | `agent_store` | Agent 商店（已注释，未用） |

> 备注：`models/agent_store.ts` 与 `sync.ts` 中 `// import './agent_store'` 被注释；`user_models` 的 `apiKey` 在 `get_models` 返回时被刻意隐藏（避免泄露）。

---

## 4. LLM 模型代理（核心机制）

前端/插件通过 `POST /api/chat_proxy` 请求任意 OpenAI 兼容模型。

### 4.1 请求链路

`routes/chat-proxy.ts`：

1. 从 body 解构 `agent, messages, model, provider, tools, temperature, max_tokens, stream, response_format, enable_thinking, reasoning_effort` 等。
2. `getModelConfig(provider, model)`（`service/model.ts`）从 `user_models` 表按 `{provider, model}` 查 `{apiKey, baseUrl}`，带 5 分钟 LRU 缓存（`resetModelCache` 清缓存）。
3. `getOpenaiInstance(apiKey, baseUrl)`（`service/openai.ts`）创建 `OpenAI` 实例（缓存）；内网自签名 HTTPS 会跳过证书校验（`rejectUnauthorized:false`），`maxRetries:0`，超时 120s，带 `HTTP-Referer`/`X-Title` 头。
4. `buildModelOptions(provider, model, params)`（`llm/model-config.ts`）按供应商把 `enable_thinking` / `reasoning_effort` 等统一翻译成各家 API 参数（OpenAI/OpenRouter/DeepSeek/Moonshot/Aliyun/Zhipu/Mistral/Anthropic/Gemini 各有不同映射，见该文件顶部注释表）。
5. 非流式：`chatProxy(...)` → `openai.chat.completions.create({ model, messages, tools, ...modelOptions })`。
6. 流式：`chatStreamProxy(...)` 返回 Web `Response`（`ReadableStream`，SSE 格式 `data: {...}` + `[DONE]`），再经 `forwardStream` 用 `reply.raw.writeHead` 劫持 reply 转发（绕过 CORS 插件，所以手动拼 `buildCorsHeaders`），`text/event-stream`。

### 4.2 流式格式

每个 chunk：`data:{json}\n`（含 `choices[].delta`、`usage`），末尾 `\n[DONE]\n`。`llm/chat_proxy.ts` 内也有 token 估算（`calculateTokens`，基于 `js-tiktoken` gpt-4o）与 `mergeToolCalls`（按 `index` 合并增量 tool_calls）。

### 4.3 供应商常量
`constants/llm-model.ts` 的 `Providers` 列出知名供应商默认 `baseUrl`（openai/openrouter/siliconflow/deepseek/mistral/zhipu/zai/minimax/moonshot/aliyun/ollama）。`web-admin/src/constants/providers.ts` 有镜像列表。运行时实际配置存在 `user_providers` + `user_models` 表，由后台管理。



---

## 5. 管理后台 `web-admin/`

系统级管理员后台，构建产物输出到 **`server/public/admin/`**（vite `base:'/admin/'`，`outDir: ../server/public/admin`）。

- 技术栈：**Vite 5 + React 18 + TypeScript + Tailwind CSS + shadcn/ui（Radix）+ react-router-dom v6 + zod + react-hook-form + sonner**。别名 `@` → `src/`。
- 开发：`npm run dev`（端口 5173，`/api`、`/auth` 代理到 `127.0.0.1:3000`）。构建：`npm run build`。
- 路由（`App.tsx`，BrowserRouter，`RequireAuth` 守卫 `admin_token` localStorage）：`/login`、`/`(Dashboard)、`/users`、`/models`、`/config`、`/add-in-office`、`/add-in-wps`、`/add-in-onlyoffice`。
- `api/client.ts`：`request()` 封装——自动带 `Authorization: Bearer <admin_token>`，解包 `{code,data,message}`，401 清会话跳登录。`login()` 调 `/auth/login`。
- `api/admin.ts`：用户 CRUD（`/api/admin/users`、`users/create|update|remove`）、统计（`/api/admin/stats`）、模型 CRUD（`/api/admin/models/*`）、Provider（走 `/api/models/*`）、站点配置（`/api/admin/config`）。
- 页面：Dashboard（概览统计卡片）、Users（用户增删改/设管理员/启停）、Models（供应商 + 模型管理，含从 provider 拉模型、配置 apiKey/baseUrl）、AddIn*（各平台插件安装指引与 manifest）。
- **鉴权**：所有 `/api/admin/*` 由服务端 `admin.ts` 的 `preHandler` 校验 `isAdminUser`，非管理员返回 403。

---

## 6. 静态发布 `server/public/`

代码/前端产物会发布到 `server/public/`，由 `@fastify/static` 静态托管（prefix `/`）：

```
server/public/
├── admin/          # web-admin 构建产物（/admin 入口，SPA fallback 到 admin/index.html）
├── sally-chat/     # 聊天 SPA（sally-chat/sally-chat/index.html，作为站点首页）
├── only-chat/      # OnlyOffice 插件产物
├── manifest/       # 各插件 manifest
├── certificates/   # 证书
├── css/ font/ icons/ image/ lib/ script/  # 通用静态资源
└── logo.svg
```

---

## 7. 构建与部署

### 7.1 Docker（推荐）

- 根目录 `docker-compose.yml`：`app`（构建 + 运行，端口 `${PORT:-3000}:3000`）+ `db`（`postgres:16-alpine`，healthcheck），`app-data` 与 `pg-data` 两个 volume。compose 校验 `POSTGRES_PASSWORD`、`JWT_SECRET`、`ADMIN_PASSWORD` 必须设置。
- `Dockerfile`：多阶段。**builder** 阶段先 `npm install` server 与 web-admin 依赖 → `cd web-admin && npm run build`（产出 `server/public/admin`）→ `cd server && npm run build`（esbuild 打包到 `dist/`）；**runner** 阶段用非 root 用户 `enterprise`，`npm prune --omit=dev`，`CMD ["node","server/dist/app.js"]`。

### 7.2 本地开发

```bash
# 服务端（需本机 Postgres）
cd server && npm install && cp .env.example .env.local && npm run dev   # tsx watch，默认 3000

# 管理后台（热更新 + 代理到 3000）
cd web-admin && npm install && npm run dev   # http://localhost:5173

# 一键部署
docker compose up -d --build
```

### 7.3 服务端脚本（`server/package.json`）

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | tsx watch 开发 |
| `npm run build` / `build:bundle` | esbuild 打包 `src/app.ts` → `dist/bundle.js`（`build-bundle.mjs`，`pg` 等 native 模块 external）+ `dist/app.js` 包装 |
| `npm start` | 运行 `dist/app.js`（`-r dotenv/config`） |
| `start:pm2` | pm2 集群（`ecosystem.config.js`，`instances:"max"`） |
| `build:docker` / `build:docker-for-amd64` | 构建镜像（支持 linux/amd64 交叉构建） |


---

## 8. 环境变量（`server/.env(.example)`）

| 变量 | 说明 |
| --- | --- |
| `PORT` / `HOST` / `NODE_ENV` | 监听端口/地址/环境 |
| `DATABASE_TYPE` | 必须 `postgres` |
| `POSTGRES_HOST/PORT/USER/PASSWORD/DATABASE/SSL` | PostgreSQL 连接（Docker 内 host=`db`） |
| `JWT_SECRET` | JWT 签名密钥（生产必填，`openssl rand -hex 32` 生成） |
| `ADMIN_EMAILS` / `ADMIN_PASSWORD` | 初始管理员（逗号分隔邮箱），首启 seed |
| `ENABLE_REGIST` | 是否开放自助注册（默认 true） |
| `DOMAIN_NAME` / `SITE_NAME` | 站点域名 / 名称（用于 server-config、OpenAI 头） |
| `DATA_DIR` | 运行时数据目录（uploads/projects/skills/memories/config），Docker 内 `/app/server/data` |
| `OPENAI_*` / `DEEPSEEK_*` / `SILICONFLOW_*` | 可选 LLM 供应商 key（主要配置在后台，此处为兜底） |
| `JWT_EXPIRES_IN` | JWT 过期时间（默认 30d） |

---

## 9. 关键约定 / 注意事项

- **数据库仅 PostgreSQL**：`models/db.ts` 对非 postgres 直接 `throw`。改表结构用 `sequelize.sync({ alter: true })`（自动），慎用 `force`（会删表）。
- **统一响应信封**：所有接口返回 `{ code, data, message }`，`code===0` 成功；`web-admin` 与前端都按此解包。改接口务必保持该约定。
- **路由双实现**：绝大多数接口同时提供 `POST` 与 `GET`（GET 为空壳）以兼容 sally-chat 前端调用方式。
- **鉴权分层**：全局 `/api/*` 强制 JWT；`/api/admin/*` 额外要求 `isAdmin`；`/api/mcp-gateway/admin/*` 用 `mcpAdminToken`。改受保护接口注意三层各自的门禁。
- **模型/Provider 关系**：`user_providers` 存供应商（baseUrl+apiKey），`user_models` 存「某供应商下可用模型」；`getModelConfig` 从 `user_models` 取 `{apiKey,baseUrl}` 建 OpenAI 实例，改配置后要 `resetModelCache()`。
- **流式需保持连接**：`forwardStream` 劫持 reply 手写 CORS 头；反向代理（Nginx）需保留 `Connection: upgrade` 并关缓冲，否则 SSE 断流。
- **构建产物**：改 `server/` 后端后需 `npm run build`（esbuild）并重启；改 `web-admin/` 后需 `npm run build` 才会更新 `server/public/admin`（Docker 镜像才会带新后台）。
- **绕过产物目录**：`server/dist/`、`server/public/`、`server/data/` 为产物/数据，搜索源码请跳过；`server/node_modules`、`web-admin/node_modules` 同理。
- **安全**：`cli.ts` 能执行 shell（带 `rm -rf`/`sudo`/`mkfs` 等危险命令黑名单）；`file.ts` 能读写本地文件；这些接口鉴权后仍属高危，企业内网使用注意边界。
- **MCP**：`lib/mcp-gateway/` 管理 MCP 服务器（stdio / streamable-http），用户/管理员服务器持久化在 `data/mcp-user-servers.json`、`data/config/mcp.json`；内置 MCP 有 `builtin-mcp/paper-search`（多平台论文搜索）与 `builtin-mcp/zotero`。
- **Wiki 知识库**：`routes/wiki.ts` + `services/wiki/*`（文件解析、任务队列、llm-client、wiki-manager），支持 ingest / search / synthesis / export。
