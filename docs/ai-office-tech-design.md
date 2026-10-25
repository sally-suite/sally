# AI Office（WorkBuddy）技术方案

> 依据 [AI-Office-PRD](./AI-Office-PRD.md) 与当前 `enterprise-chat` + `packages/chat-list`（enter 构建）实现现状整理。  
> 目标：开源 WorkBuddy 形态 — 首页聊天 + 只读预览；编辑在新浏览器 Tab；OnlyOffice **开发者版** + Automation API；可分享的深链 URL。

---

## 1. 现状与差距

| 维度 | 当前（feature 分支 POC） | PRD 目标 |
|------|-------------------------|----------|
| 首页 | `index.enter.tsx` → `layoutMode="tabbed"`，工作台内多 Tab 嵌 OnlyOffice | 首页仅聊天 + 预览，**不创建 OO 会话** |
| 编辑入口 | `handleOpenInEditor` 切换 `WorkbenchTabBar` | **新浏览器 Tab**，左 70% 编辑器 + 右 30% 文档会话 |
| 路由 | `createHashRouter`，企业入口 `/chat#/` | 可分享路径，如 `/chat/p/{projectId}/f/{fileRef}` |
| OnlyOffice | **documentserver-de** + `POST /api/onlyoffice/session` + callback 落盘 | 在许可下接入 **Command API**、**Plugin JSAPI**、**DocBuilder** |
| 协同锁 | 无 | `IDLE` / `ONLINE_EDITING` + `online_session_count` |
| 文档会话 | 与项目聊天共用 `ChatRender` | 独立「文档主会话」+ 临时会话 + 回项目会话 |

**可复用资产（保留）**

- `enterprise-chat/server/src/routes/onlyoffice-editor.ts`：session、token 下载、callback 保存
- `packages/chat-list/components/onlyoffice-editor`：`DocsAPI.DocEditor` 封装
- `onlyoffice-tokens.ts` / `onlyoffice-doc.ts` / JWT 工具
- Docker：`docker-compose.onlyoffice.yml`、`ONLYOFFICE_INTERNAL_URL` 约定

**建议收敛（下一阶段）**

- enter 首页改回 `layoutMode="default"`，工作台 Tab / 内嵌 OO 仅作过渡或删除
- 编辑逻辑迁到独立页面 + `window.open`

---

## 2. 总体架构

```mermaid
flowchart TB
  subgraph browser [Browser]
    Home["/chat — 项目聊天 + 预览"]
    DocPage["/chat/p/:pid/f/:ref — 编辑页"]
    Home -->|Edit 新 Tab| DocPage
  end

  subgraph api [enterprise-chat/server]
    Files["/api/files/* 项目沙箱"]
    OOSess["/api/onlyoffice/session"]
    OOFile["/api/onlyoffice/file/:token"]
    OOCb["/api/onlyoffice/callback"]
    DocMeta["/api/documents/* 元数据/锁/版本"]
    Cmd["/api/onlyoffice/command/* 代理 Command API"]
    Builder["docbuilder-worker DocBuilder 离线通路"]
  end

  subgraph oo [OnlyOffice Developer DS]
    DS[Document Server]
    Plugin[Sally OO Plugin]
  end

  DocPage --> OOSess
  DocPage --> DS
  DS --> OOFile
  DS --> OOCb
  Cmd --> DS
  Builder --> Files
  DocMeta --> Builder
```

**双写入（PRD 铁律）**

- `online_session_count > 0` → 禁止 DocBuilder 覆盖写；仅 Plugin / 协同流写入
- `count === 0` → 允许后台 DocBuilder 生成新版本

调度放在 **服务端**（`document-lock` 服务），客户端只上报 presence。

---

## 3. URL 与路由设计

### 3.1 推荐路径（挂在企业聊天 SPA 下）

企业静态入口已是 `/chat`（`app.ts` 单独返回 `sally-chat` HTML）。在 **enter 构建** 使用 **Hash 或 Browser 路由** 时，建议统一为：

| 用途 | URL 示例 | 说明 |
|------|----------|------|
| 首页 | `https://host/chat` 或 `https://host/chat#/`` | 现有结构，左侧项目、中间聊天、右侧预览 |
| 只读预览（可选深链） | `/chat#/p/42/preview/报告.docx` | 不调 session，仅预览组件 |
| **编辑页（MVP）** | `/chat#/p/42/edit/报告.docx` | 打开即 `POST session`，占协同锁 |
| 外链分享（后续） | `/share/d/{shareToken}` | 与项目 ID 解耦，PRD 访客审批 |

若希望 **无 hash 的干净 URL**（用户提出的 `/<project_id>/...`），需二选一：

1. **服务端 History 模式**：`GET /p/:projectId/f/*` → 返回同一份 `sally-chat/index.html`，前端 `createBrowserRouter` + `basename: '/'`；与 admin SPA 的 fallback 需 **按前缀分流**（见 3.3）。
2. **保持 hash**：对外分享用 `https://host/chat#/p/42/edit/...`（实现成本最低，与现有 `createHashRouter` 一致）。

**`fileRef` 编码规则**

- 优先：**项目内相对路径** URL 编码，如 `edit/%E6%8A%A5%E5%91%8A.docx` 或 `edit/docs/report.docx`
- 可选：稳定 **`fileId`**（DB 表 `project_files`）→ `edit/fid/128`，解析 API 返回 `relativePath`
- 禁止把绝对磁盘路径放进 URL；一律经 `resolveSandboxPath` + 权限校验

### 3.2 前端路由（`packages/chat-list/apps/chat`）

enter 专用路由文件 `index.enter.tsx`（或 `apps/chat/index.enter.tsx`）扩展：

```text
/                          → ChatPage (default 布局，仅预览)
/p/:projectId/edit/*       → DocumentWorkspacePage（懒加载）
/p/:projectId/preview/*    → 可选：只读预览页
/share/d/:token            → 后续：访客页
```

`DocumentWorkspacePage` 职责：

1. `useParams` 解析 `projectId`、`fileRef` → `GET /api/projects/:id/files/resolve?ref=`
2. 鉴权失败 → 登录或 403 页
3. `POST /api/onlyoffice/session`（mode=edit）
4. 布局：顶栏 + `OnlyOfficeEditor`（70%）+ `DocumentChatPanel`（30%，MVP 可先占位或复用 `ChatRender` + `sessionId`）
5. `beforeunload` / `pagehide`：`POST /api/documents/:fileKey/presence` `{ delta: -1 }`（`sendBeacon`）

首页 **Edit**：

```ts
const url = buildDocumentEditUrl(projectId, file.path);
window.open(url, '_blank', 'noopener');
```

### 3.3 后端 SPA fallback（`enterprise-chat/server/src/app.ts`）

当前 404 fallback 全部进 **admin** SPA。需改为：

```text
/api/*           → 404 JSON
/chat, /chat/*   → sally-chat index.html
/p/*, /share/*   → sally-chat index.html（若采用 Browser 路由）
/admin, /        → admin index.html（保持）
```

避免编辑深链落到 admin。

---

## 4. API 分层（在现有 OnlyOffice 路由上扩展）

### 4.1 已有（保持）

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/onlyoffice/session` | 登录用户，body: `{ projectId, filePath, mode }` |
| GET | `/api/onlyoffice/file/:token` | DS 拉取文件（短期 token） |
| POST | `/api/onlyoffice/callback` | status 2/6 等落盘 |

### 4.2 MVP 新增

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/projects/:projectId/files/resolve` | `ref` → `{ filePath, name, mime, canEdit, canView }` |
| POST | `/api/documents/presence` | `{ projectId, filePath, sessionId, delta: ±1 }` 维护 `online_session_count` |
| GET | `/api/documents/:projectId/:filePath/status` | `{ state: IDLE \| ONLINE_EDITING, onlineCount }` |

`filePath` 在 API 中用 **项目相对路径**（与 sandbox 一致），URL 中的 `ref` 与此对齐。

### 4.3 Developer / Automation（Phase 2+）

| 能力 | 实现要点 |
|------|----------|
| **Command API** | 服务端 `onlyoffice-command.ts` 代理 DS `coauthoring/CommandService.ashx`（JWT 与 DS 一致）；`forcesave`、`info`、断开用户 |
| **Plugin JSAPI** | 自定义插件包挂 DS `sdkjs-plugins` 或 `editorConfig.plugins`；选区 AI → `postMessage` 到右侧聊天或直连后端任务队列 |
| **DocBuilder** | 独立 Node 进程/容器，调官方 `docbuilder`；任务前 `GET status` 必须为 `IDLE`；产出写新版本 + 通知项目/文档会话 |

环境变量扩展：

```env
ONLYOFFICE_URL=https://oo.example.com
ONLYOFFICE_INTERNAL_URL=http://app:3000
ONLYOFFICE_DEVELOPER=true
ONLYOFFICE_COMMAND_URL=...   # 通常同 DS
DOCBUILDER_BIN=/usr/bin/docbuilder
```

Docker：镜像换 `onlyoffice/documentserver-de`（或企业许可镜像），挂载 license；compose 与 `only-chat` 文档对齐。

---

## 5. 文档状态机与 AI 路由（与 PRD 对齐）

**状态（每 `projectId + filePath` 或 `fileId`）**

```text
IDLE              online_session_count == 0
ONLINE_EDITING    online_session_count > 0（仅 edit 模式 session 计入）
```

**计数规则**

- 编辑页加载且 `mode=edit` → +1（带 `sessionId` 防重复）
- Tab 关闭 / 心跳超时（如 90s 无 heartbeat）→ -1
- 只读预览、未审批外链 → 不计数

**AI 任务路由（服务端）**

```text
if ONLINE_EDITING:
  if 选区小改 → 队列 → Plugin 写入（段落锁）
  if 全文/复杂 → 仅生成方案消息，待「应用」后经 Plugin 分段写入
else IDLE:
  → DocBuilder 任务队列 → 新版本
```

单文件 **AI 任务串行队列**（Redis/DB `document_ai_jobs`）。

---

## 6. 文档会话（右侧 30%）

数据模型（建议 PostgreSQL，与 enterprise 现有 DB 一致）：

- `document_threads`：`(project_id, file_path)` 唯一「主会话」
- `document_thread_members`：进入编辑页自动 join
- `chat_messages` 增加 `thread_id` 或独立 `document_messages`（与项目聊天隔离）

前端：

- `DocumentChatPanel`：`threadType: main | temp`，切换不卸载左侧 OO iframe
- 「返回项目会话」：`window.opener?.focus()` 或 `open(/chat#/project/42)`，不关编辑 Tab

外链访客：仅绑定 `document_threads.id`，**不可**查询项目 `thread_id`。

---

## 7. 权限（MVP → 完整）

**MVP**：复用项目成员 + 沙箱 `validateRealPathWithinProject`（与 session 路由一致）。

**后续（PRD 第十章）**：

- 文件夹 ACL + 分享 token（只读 / 可申请编辑）
- 审批流 → 聊天卡片 + `guest_permissions` 表
- session 创建时校验 `canEdit`；preview 校验 `canView`

---

## 8. 前端模块拆分（建议目录）

```text
packages/chat-list/
  pages/chat/
    chat-page.tsx          # default 布局，去掉 tabbed 或 enter 不用 tabbed
    index.enter.tsx        # export default ChatPage default
  pages/document-workspace/
    index.tsx              # 70/30 布局
    header.tsx
    document-chat-panel.tsx
  utils/document-url.ts    # buildDocumentEditUrl, parseFileRef
  apps/chat/
    index.enter.tsx        # 路由表含 /p/:projectId/edit/*
```

`onlyoffice-editor` 保持纯展示；presence 在 workspace 页。

---

## 9. 实施阶段

| 阶段 | 交付 | 依赖 |
|------|------|------|
| **P0** | 分支 `feature/ai-office-workbuddy`；容器内 OO 保存闭环（已完成 POC） | — |
| **P1** | 首页仅预览；Edit `window.open`；`DocumentWorkspacePage` + URL；SPA fallback 修正 | 无 Developer 许可亦可 |
| **P2** | presence + `IDLE/ONLINE_EDITING`；文档主会话 API + 右侧面板 MVP | DB 迁移 |
| **P3** | Developer DS + Automation `createConnector`；doc/sheet/slide add-on；range lease | ✅ 本分支 |
| **P4** | DocBuilder worker + 版本链；AI 双通路 + 审批/分享 | 队列基础设施 |

---

## 10. 风险与决策

1. **Hash vs History URL**：先 hash 可最快上线；若产品强需求 `/{projectId}/...`，同步改 `app.ts` fallback + `createBrowserRouter`。
2. **fileRef 用路径还是 ID**：路径与现 sandbox 一致、零迁移；ID 更适合改名与审计，可并存（URL 用 fid，解析到 path）。
3. **协同锁准确性**：仅靠 `beforeunload` 不可靠，必须 **心跳 + TTL**。
4. **JWT**：生产开启并与 DS `JWT_SECRET` 一致；签名 payload 遵循 OnlyOffice 文档（避免多余 `iat` 导致 DS 拒载）。
5. **Automation API** 仅 Developer/Enterprise DS；社区版无法做 Command/DocBuilder，需 compose 切换并记录许可。

---

## 11. 与当前代码的具体改动清单（P1）

1. `index.enter.tsx`：`layoutMode="default"`（或删除 tabbed 分支）。
2. `file-preview/index.enter.tsx`：`onOpenInEditor` → `buildDocumentEditUrl` + `window.open`。
3. 新增 `document-workspace` 页面与 enter 路由。
4. `app.ts`：`/chat/*`、`/p/*` fallback 到 sally-chat。
5. 新增 `files/resolve`、`documents/presence` 路由（薄封装 sandbox + 内存/Redis 计数）。
6. 文档：Developer 镜像与 `ONLYOFFICE-DOCKER.md` 增补许可说明。

---

文档协作 Agent（前端循环、@AI 执行端、range lease）详见 **[ai-office-document-agent.md](./ai-office-document-agent.md)**。

---

*文档版本：2026-10-22，分支：`feature/ai-office-workbuddy`。*
