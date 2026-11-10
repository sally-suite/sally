---
name: Desk 云端本地切换
overview: 在桌面版增加单台 enterprise 连接：BackendScope 按项目切 file/history/loop 主机；企业桌面已登录远程后 LlmScope 固定走企业模型（隐藏本机模型与秘钥），本地项目 agent-loop 仍在本机执行但 LLM 转发至企业 chat_proxy。
todos:
  - id: backend-scope
    content: 新增 BackendScope + IProject.backend 字段 + setActiveBackendScope 与 project_changed 挂钩
    status: completed
  - id: request-desk
    content: 实现 request.desk.ts：按 scope 拼接 baseUrl 与分路 getToken（local vs remote JWT）
    status: completed
  - id: remote-auth-ui
    content: 设置面板（企业服务器 + Sally 云模型分区）+ remote token + 改造启动弹窗/checkAuth
    status: completed # enterprise-server-settings、auth.remote.desk、remote.desk token 存储；license-setting 已配远程跳过自动弹窗并隐藏 Sally 激活区；userContext checkUserState 企业态不挡本地流程（hasSallyLicense/isRemoteAuthenticated 拆分）；远程 401 → 清 token + desk_remote_auth_expired → 弹设置
  - id: merge-projects
    content: 扩展 useProject.desk：合并本地/远程 get_projects，双默认项目 UI 区分
    status: completed
  - id: scope-urls
    content: file watch、MCP、其它 SHEET_CHAT_SITE 硬编码改为读 scope
    status: completed # file-list-viewer 用 getScopedApiOrigin；MCP 走 DeskScopeBridge + getScopedMcpGatewayUrl/mcp-proxy-base
  - id: llm-scope
    content: LlmScope（已连企业则模型/chat_proxy/loop-LLM 全走远程）+ selector.enter 桌面复用 + 隐藏本地模型设置
    status: completed # getLlmApiScope + request.desk 分路；desk agent-loop llmBackend=remote 转发 chat_proxy；插件 getAgentRunExtras；selector 监听 remote auth 刷新；已登录远程时隐藏「+ 新建模型」与 ModelSetting
  - id: e2e-verify
    content: 验收：本地项目+企业模型 agent-loop、云端项目、history 切换无串线
    status: pending # desk 构建已通过（webpack build:desk 成功）；待手工验收用例
isProject: false
---

# 桌面端本地 / 云端项目切换方案

## 现状结论（代码已具备的基础）

| 能力 | 桌面（desk） | 企业（enter） |
|------|-------------|---------------|
| 前端入口 | [`sally-chat/static/sally-chat/index.tsx`](sally-chat/static/sally-chat/index.tsx) + webpack `.desk.tsx` 优先 | 同入口 + `.enter.tsx` |
| API 根地址 | [`packages/chat-list/config/site.desk.ts`](packages/chat-list/config/site.desk.ts)：`SHEET_CHAT_SITE = window.SERVER_URL \|\| ''`（空 = 同源 desk-chat） | 同逻辑 |
| HTTP 客户端 | [`packages/chat-list/utils/request.ts`](packages/chat-list/utils/request.ts) 单例，`baseUrl = SHEET_CHAT_SITE`，`getToken()` 统一带头 | 相同 |
| 首页 Agent | [`plugins/sally-chat/index.desk.tsx`](packages/chat-list/plugins/sally-chat/index.desk.tsx) 已继承 `SallyServerAgentLoop` | enter 同路径 |
| agent-loop | desk / enterprise 均有 [`/api/agent-loop/run`](packages/chat-list/service/agent-loop.ts) | 工具实现差异（`createDeskPathSandbox` vs enterprise sandbox） |
| 项目列表 | [`hook/useProject.desk.ts`](packages/chat-list/hook/useProject.desk.ts) 仅 `userApi.getProjects()` → 本地 DB | [`hook/useProject.enter.ts`](packages/chat-list/hook/useProject.enter.ts) + `shared` 协作项目 |
| 文件服务 | `storage === 'local'` → [`LocalFileService`](packages/chat-list/service/file/local.ts) 调 `@api` file 接口 | enter 默认服务端沙箱 `storage: 'local'` |

**缺口**：没有「按项目切换 backend」层；`request` / `gen()` / `agent-loop` 全局指向一个 origin；桌面无法拉取远程 `get_projects`；认证是 license 激活 vs 企业 JWT 两套体系未并存。

```mermaid
flowchart LR
  subgraph ui [Desk SPA same origin localhost]
    ProjectSwitch[当前项目]
    Scope[BackendScope]
    Http[request.desk]
  end
  subgraph local [desk-chat server]
    LocalAPI["/api/*"]
    LocalLoop[agent-loop]
  end
  subgraph remote [enterprise-chat server]
    RemoteAPI["/api/*"]
    RemoteLoop[agent-loop]
  end
  ProjectSwitch --> Scope
  Scope --> Http
  Http -->|backend=local| LocalAPI
  Http -->|backend=remote| RemoteAPI
  SallyPlugin[SallyServerAgentLoop] --> Http
```

---

## 目标行为（对齐你的选型）

1. **单台远程**：设置里配置一个 `Remote Base URL`（如 `https://corp.example.com`，归一化无尾斜杠）。
2. **认证**：
   - **本地项目**：继续走 desk-chat（企业版桌面可弱化/跳过 license 激活，仅本地 API 需要时保留现有 [`userContext.desk.tsx`](packages/chat-list/store/userContext.desk.tsx) 逻辑）。
   - **已配置远程 URL**：对远程调用必须 **邮箱 + 密码** 登录 enterprise [`POST /auth/login`](enterprise-chat/server/src/routes/auth.ts)，JWT 存本地（如 `remote-enterprise-token`），用于模型列表、`chat_proxy`、`agent-loop`、file、history 等一切远程 `/api/*`。
3. **项目切换**：
   - 列表 = 本地 `get_projects` ∪ 远程 `get_projects`（含 enterprise 的 `shared` 字段，见 [`listProjectsForUser`](enterprise-chat/server/src/service/project-access.ts)）。
   - 选中 **本地项目** → API base = 同源 desk；agent-loop 在 **本机 desk-chat** 跑（读写本机/绑定目录）。
   - 选中 **远程项目** → API base = 配置的 Remote URL；agent-loop 在 **enterprise** 跑（服务端沙箱 + landlock 等）。

---

## 核心设计：`BackendScope`（建议新增，仅 desk 构建使用）

新增 [`packages/chat-list/service/backend-scope.desk.ts`](packages/chat-list/service/backend-scope.desk.ts)（名称可调整）：

```ts
export type BackendKind = 'local' | 'remote';

export interface BackendScope {
  kind: BackendKind;
  baseUrl: string;        // local: ''（相对同源）；remote: 配置的绝对 URL
  getToken: () => Promise<string | undefined>;
}

// 全局「当前请求域」，在切换项目时更新（单页同一时间只有一个 active scope）
let activeScope: BackendScope;
export function setActiveBackendScope(scope: BackendScope): void;
export function getActiveBackendScope(): BackendScope;
export function resolveScopeForProject(project: IProject): BackendScope;
```

**扩展 `IProject`**（[`types/api/user.ts`](packages/chat-list/types/api/user.ts)，字段可选、enter 忽略）：

- `backend: 'local' | 'remote'` — 列表合并时打上标签
- `shared?: boolean`、`accessRole?` — 远程列表原样透传（UI 展示协作项目）
- **不**改 `id`：本地 id=3 与远程 id=3 允许共存；靠 `backend` 区分；切换项目时 scope 决定打哪台服务器

**与 `current_project` localStorage**：保存完整 `IProject`（含 `backend`）；`getProjectFileService()` 在 remote 项目下仍用 `LocalFileService`（语义是「服务端本地盘」，只是 HTTP 打到 enterprise）。

---

## HTTP 层改造（关键路径）

1. 新增 [`packages/chat-list/utils/request.desk.ts`](packages/chat-list/utils/request.desk.ts)（desk webpack 已优先 `.desk.ts`，会覆盖默认 `request.ts`）：
   - `prepareConfig` 中：`fullUrl = getActiveBackendScope().baseUrl + path`
   - `Authorization`：调用 scope 的 `getToken()`（local 用现有 `getToken()`；remote 用 `getRemoteToken()`）
   - 流式 `interceptFetchByStreamLine` 同样走 scope（agent-loop / chat_proxy 依赖此项）

2. [`packages/chat-list/utils/api.ts`](packages/chat-list/utils/api.ts) 的 `gen()` 无需改签名——仍用 `http` import，desk 构建自动解析到 `request.desk.ts`。

3. **散落的绝对 URL** 需改为读 scope（desk 变体或共用 helper）：
   - [`file-list-viewer/index.desk.tsx`](packages/chat-list/components/file-list-viewer/index.desk.tsx) 中 `SHEET_CHAT_SITE` 的 file watch / 下载
   - [`mcp/registry.desk.ts`](packages/chat-list/mcp/registry.desk.ts)：`MCP_GATEWAY_URL` → ``${scope.baseUrl}/api/mcp-gateway``
   - 可选：[`config/site.desk.ts`](packages/chat-list/config/site.desk.ts) 导出 `getMcpGatewayUrl()` 委托 scope

4. **切换挂钩**：在已有 `project_changed` 派发处（如 [`project-panel/index.desk.tsx`](packages/chat-list/components/project-panel/index.desk.tsx)）及 `setCurrentProject` 内调用 `setActiveBackendScope(resolveScopeForProject(project))`；并在 ChatProvider 初始化恢复 `current_project` 时设置一次 scope。

---

## UI 设计（推荐：不单独做顶部「本地 / 服务器」总开关）

### 原则

- **一个真相来源**：当前选中的 **项目** 决定 backend（`IProject.backend` → `BackendScope`）。不要让用户同时维护「环境模式」和「项目」两套状态（容易出现：顶部选「云端」但仍是本地项目 → Agent 写错盘）。
- **类似 Codex / VS Code Remote**：环境是 **工作区的属性**，不是全局收音机按钮；切换 = 换项目（或换工作区），顶栏只做 **只读提示**。
- **服务器连接**（Base URL、邮箱登录）放在 **设置**，不挤占主聊天顶栏。

### 推荐布局（三层）

```text
┌─ 设置 ─────────────────────────────────────────────┐
│  远程服务器 URL  [ https://corp.example.com ]  [测连] │
│  企业账号登录    email / password  （未登录时禁用云端区）│
└────────────────────────────────────────────────────┘

┌─ 现有项目下拉 / 侧栏 ProjectList（主操作）─────────────┐
│  [ 当前：市场分析 · 云端 ▾ ]  ← 触发器上带小标签          │
│  ┌─ 本地 ─────────────────────────────────────────┐  │
│  │  ○ 默认项目                                      │  │
│  │  ○ 财报整理（~/Work/财报）                        │  │
│  │  ＋ 新建本地项目…                                 │  │
│  └────────────────────────────────────────────────┘  │
│  ┌─ 云端 ─────────────────────────────────────────┐  │
│  │  （未登录：一行「连接企业服务器」→ 打开设置）        │  │
│  │  ○ 默认项目                                      │  │
│  │  ○ PRD 协作 · 共享                                │  │
│  │  ＋ 新建云端项目…                                 │  │
│  └────────────────────────────────────────────────┘  │
│  [ 可选 ] 筛选：全部 | 本地 | 云端  （仅列表内 Tab）    │
└──────────────────────────────────────────────────────┘

┌─ ChatHeader / 文件面板顶（轻量，只读）─────────────────┐
│  🖥 本地执行  或  ☁ corp.example.com · user@corp.com   │
│  （可点击「切换项目」聚焦到下拉，不作为第二套开关）       │
└──────────────────────────────────────────────────────┘
```

### 要不要在「项目顶部」加本地 / 服务器切换组件？

| 方案 | 建议 |
|------|------|
| **A. 顶栏 SegmentedControl「本地 \| 云端」** | **不推荐作唯一入口**。若保留，只能当作项目列表 **筛选器**（等同下拉里的 Tab），且切换 Tab **不会**改 API scope，直到用户点选具体项目；切换项目后 Tab 应跟当前 `project.backend` 联动，避免双状态。 |
| **B. 本地 / 云端项目混在一个扁平列表 + 徽章** | 可用作 **「全部」Tab** 下的视图；项目少时够用，项目多时扫一眼累。 |
| **C. 分组列表（本地块 + 云端块）** | **推荐默认**；和 enter 侧栏逻辑接近，桌面用户也容易理解「两个篮子」。 |
| **D. 仅设置里配服务器，列表只显示已连接云端项目** | 与 C 组合；未配 URL 时整块「云端」隐藏，界面与现网桌面一致。 |

**结论**：**不要**在聊天主顶栏再做一个与「选项目」平级的环境切换；用 **分组项目列表 + 当前项目上的 backend 标签 + 顶栏只读状态条**。列表内可加 **全部 / 本地 / 云端** 小 Tab（项目 > 8 时有用），实现成本低。

### 交互细节

1. **切换项目**：取消进行中的 agent-loop / 流式；刷新会话列表、文件树、模型列表（已有 `project_changed` 链路可复用）。
2. **两个默认项目（id=0）**：文案固定为「默认项目（本地）」「默认项目（云端）」，图标 `Laptop` / `Cloud`，避免同名困惑。
3. **创建入口**：分组内各有一个「新建」；云端未登录时「新建云端项目」→ 引导设置登录。
4. **协作项目**：云端项右侧 `共享` 角标（与 enter `shared` 一致）；设置里不进成员管理也可 Phase 3 再做。
5. **模型选择器**：远程项目时在模型下拉顶部一行灰字「使用服务器配置的模型」；本地仍显示本机/自定义 API（避免用户以为顶栏切了「云端」就能用云端模型却还在本地项目）。

### 与工程实现的对应

- [`project-panel/index.desk.tsx`](packages/chat-list/components/project-panel/index.desk.tsx) / [`nav-left/project-list.tsx`](packages/chat-list/components/nav-left/project-list.tsx)（desk 解析到带文件夹选择的版本）：改为 **分组渲染** + 触发器展示 `backend` 标签。
- 新增小组件 `project-backend-badge.desk.tsx`（触发器 / 列表行 / ChatHeader 共用）。
- 设置：[`license-setting/index.desk.tsx`](packages/chat-list/components/license-setting/index.desk.tsx) 增加「企业服务器」折叠区（URL + 登录态）。

---

## 项目列表与 UI

1. **`useProject.desk.ts`**
   - `loadProjects()`：
     - `localList = await userApi.getProjects()` → 每项 `backend: 'local'`
     - 若已配置 remote URL 且 `getRemoteToken()` 存在：`remoteList = await remoteUserApi.getProjects()`（临时切 scope 或用独立 `fetchRemoteApi` 封装，避免污染 active scope）
     - 合并、`normalizeProjectList`（两个「默认项目」 id=0：展示为「默认（本地）」/「默认（云端）」或图标区分）
   - 远程未登录：列表仅本地 + 设置入口提示登录

2. **项目面板 / 侧栏**（[`project-panel/index.desk.tsx`](packages/chat-list/components/project-panel/index.desk.tsx)、[`nav-left/index.desk.tsx`](packages/chat-list/components/nav-left/index.desk.tsx)）
   - 徽章：`本地` / `云端`（协作项目可加 `shared`）
   - 创建项目：本地保留选文件夹；远程项调用 enterprise `add_project`（无客户端 path，对齐 enter [`project-list.enter.tsx`](packages/chat-list/components/nav-left/project-list.enter.tsx)）
   - 远程项目 **禁止** 绑定本机绝对路径

3. **设置页**（扩展 [`license-setting/index.desk.tsx`](packages/chat-list/components/license-setting/index.desk.tsx) 或新建 `remote-server-settings.desk.tsx`）
   - Remote Base URL 输入与校验（`GET /health` 或 `/api/server-config`）
   - 企业登录表单（复用 enter 文案 [`common.enter.*`](packages/chat-list/locales/language/zh-CN/base.json)）
   - 登出远程：清 remote token，从列表移除远程项目缓存

4. **会话 / 历史**：无需改 session 表结构；切换项目后 `getAllSessions` 自动打到对应 backend（[`session.desk.ts`](packages/chat-list/service/session.desk.ts) 已通过 `api.*`）。建议在 UI 切换项目时 **重置当前聊天 session** 或按 `projectId` 过滤（与现有 `chatContext` 中 `projectId` 字段一致）。

---

## 模型策略（推荐：连上企业服 → 只用服务器模型）

### 产品原则（对齐你的要求）

- **企业桌面**：配置 URL 且 **企业账号已登录** 后，**不再要求** 本机配模型、API Key、Sally 秘钥；模型名单与 `apiKey/baseUrl` 仅以 **企业后台 `user_models`** 为准（与 enter Web 一致）。
- **本机模型配置** 仍保留代码路径，但 **默认隐藏**；仅在没有配置企业服、或登出企业、或 **消费版 desk** 时展示。
- **文件 / Agent 工具** 仍由 **BackendScope（项目）** 决定在本机还是企业机执行；**推理（LLM）** 由 **LlmScope** 决定——企业桌面在已登录远程时 **LlmScope 恒为 remote**，与当前是本地项目还是云端项目无关。

这样可实现：**本地目录 + 公司统一模型**，无需在两处各配一遍 Key。

### 两维 Scope（不要混成一个开关）

| 维度 | 决定什么 | 企业桌面 + 已登录远程 |
|------|----------|------------------------|
| **BackendScope**（随 `IProject.backend`） | file、history、wiki、**agent-loop 进程与 shell** | 本地项目 → desk；云端项目 → enterprise |
| **LlmScope**（随企业连接态） | `get_models`、`chat_proxy`、agent-loop 内 **streamLlm** | **一律 remote**（企业 JWT + Remote URL） |

```mermaid
flowchart LR
  subgraph client [Desk SPA]
    Proj[当前项目]
    LlmScope[LlmScope]
    BackendScope[BackendScope]
  end
  subgraph desk [desk-chat]
    LoopLocal[agent-loop 本机]
    LlmForward[llm 转发]
  end
  subgraph ent [enterprise-chat]
    Proxy[chat_proxy]
    Models[user_models]
    LoopRemote[agent-loop 云端]
  end
  Proj --> BackendScope
  LlmScope -->|always remote when logged in| Proxy
  BackendScope -->|local project| LoopLocal
  BackendScope -->|remote project| LoopRemote
  LoopLocal --> LlmForward
  LlmForward -->|Bearer 用户 JWT| Proxy
  LoopRemote --> Proxy
  Models --> Proxy
```

### 前端 UI（连上企业后「本地模型不需要了」）

1. **模型选择器**：企业桌面 + `isRemoteAuthenticated` 时，webpack 解析到与 enter 相同行为：
   - 使用 [`model-select/selector.enter.tsx`](packages/chat-list/components/model-select/selector.enter.tsx)（或 `selector.desk.tsx` 内分支），仅 `gptApi.getModels()`（请求走 **remote scope**）。
   - **隐藏**：[`model-setting`](packages/chat-list/components/model-setting)、自定义 Provider、`+ 新建模型`、本机 API Key 表单。
   - 模型区脚注：「模型由企业服务器统一管理」+ 可选「在浏览器打开管理后台 /admin/models」。
2. **设置页**：企业已连接时 **不展示**「Sally 云模型 / 本地模型」区块；断开企业或纯离线安装再展示。
3. **未登录企业**：不允许选模型发送（灰显 + 引导设置登录）；**不**回落到本机模型（避免误用未审批 Key）。若需纯离线应急，可用构建开关 `DESK_ALLOW_OFFLINE_LLM=true` 打开本机配置（默认关）。

### 请求怎么走

| 能力 | LlmScope=remote（企业已登录） |
|------|------------------------------|
| 普通对话 `service/message` → `chat_proxy` | `request.desk` baseUrl = Remote，`Authorization` = remote JWT |
| `POST /api/models/get_models` | 同上 |
| **本地项目** agent-loop | 仍 `POST` 同源 `/api/agent-loop/run`（BackendScope=local），body 带 `model`/`provider` + **新增** `upstreamAuthorization`（或 `llmBackend: 'remote'`） |
| **云端项目** agent-loop | `POST` Remote `/api/agent-loop/run`；loop 内 [`enterprise llm.ts`](enterprise-chat/server/src/services/agent-loop/llm.ts) 已用企业 `getModelConfig` |

### 后端：本地 loop 用企业模型（必要改动）

现状：[`desk-chat/.../agent-loop/llm.ts`](desk-chat/server/src/services/agent-loop/llm.ts) 只走 Sally 代理或 **本机** `getModelConfig`，**不会**用企业配置。

推荐实现 **企业转发模式**（不存企业 Key 在本机 DB）：

1. **desk `agent-loop` run 请求体** 增加可选字段（与前端约定）：
   - `llmBackend: 'local' | 'remote'`（企业桌面已登录时前端固定传 `remote`）
   - `enterpriseBaseUrl` + `enterpriseToken`（或仅存 session 级令牌引用，避免日志落盘；更稳妥是短期：**服务端仅内存使用、不落库**）
2. **desk `streamLlm`**：当 `llmBackend === 'remote'` 时，SSE 转发到 `{enterpriseBaseUrl}/api/chat_proxy`（tools 与 messages 与原 loop 一致），Header `Authorization: Bearer <enterpriseToken>`；**禁止** `provider === 'sally'` 走公有云分支。
3. **enterprise 侧**：无需新接口；沿用现有 [`chat-proxy`](enterprise-chat/server/src/routes/chat-proxy.ts) + 按 JWT 的 `getModelConfig(email, provider, model)`。
4. **用量统计**：`recordUsage` 记在 **企业** 侧（转发响应里带 usage 时 desk 可选上报 enterprise 或双重记——建议 **仅企业记**，desk 记一条 `agent: sally-agent-loop-forward` 审计即可）。

**安全注意**：Token 经本机 desk 转发意味着 desk 进程能看见 JWT；企业桌面场景可接受（同 Codex 本地 CLI 持 token）。若未来要硬隔离，可改为 enterprise 发 **短期 loop-scoped token**（Phase 4+）。

### 与认证的衔接

- 企业登录成功 → `setLlmScope('remote')` + 刷新模型列表 + 若当前模型不在新列表则切企业 `DEFAULT_MODEL`（与 enter [`config/llm.ts`](packages/chat-list/config/llm.ts) 一致）。
- 企业登出 → `setLlmScope('local')`（企业桌面则模型选择器不可用直至重登；消费版恢复 Sally/本机配置）。

### 消费版 desk（对照，非默认）

- 未配置企业 URL：**行为不变**（Sally 秘钥 + 本机 `user_models` + 自定义 Key）。
- 配置了企业 URL：**可选**「模型来源：企业 | 本机」高级开关；默认仍建议 **企业优先**。

### 本机 desk-chat 已配置模型时（可选支持）

**能支持。** 本机后台模型指：desk [`user_models` / `user_providers`](desk-chat/server/src/routes/models.ts)（或 desk **web-admin** `/admin/models` 写入的配置），由本机 [`getModelConfig`](desk-chat/server/src/service/model.ts) + agent-loop [`llm.ts` 本地分支](desk-chat/server/src/services/agent-loop/llm.ts) 使用——与是否登录企业 **互不冲突**，靠 **「选中的模型」带 `llmSource` 标签** 决定走哪条 LLM 链路。

**默认（企业桌面 + 已登录）**：UI 仍以 **企业模型为主**（上一节：不强制用户再配本机 Key）。本机已配模型 **不自动出现在下拉**（避免两套配置并行迷惑运维）。

**需要用时，三种产品档位（选一写进 SKU）**：

| 档位 | 行为 |
|------|------|
| **A. 仅企业（默认）** | 已连企业 → 下拉仅企业；本机 admin 配的模型仅供 **未连企业** 或 **desk web-admin 本机调试** 使用 |
| **B. 高级开关** | 设置 →「允许使用本机服务器模型」→ 下拉分两组 **企业** / **本机**，每项标注来源；选本机项 → 该会话 `llmSource=local` |
| **C. 离线回落** | 已连企业但 `chat_proxy` / 企业 `get_models` 失败（网络/401）→ toast「改用本机已配置模型」并 **仅当本机 `Models.findAll()` 非空** 时允许发送 |

**实现要点（与 LlmScope 配合）**：

1. **`LlmScope` 细化为全局默认 + 按模型覆盖**  
   - 全局：`isRemoteAuthenticated` 时默认 `remote`。  
   - 用户选中带 `llmSource: 'local'` 的模型 → 当前会话覆盖为 `local`（存 `current_llm_source` 或挂在 model 配置上）。

2. **合并拉列表（仅 B/C）**  
   - 并行：`get_models` @ remote scope + `get_models` @ local scope（后者即现有 desk 逻辑，含 [Sally 在线 + 本机 DB 合并](desk-chat/server/src/routes/models.ts) 若仍需要）。  
   - 下拉项：`{ id, model, provider, llmSource, label }`，provider 同名时加前缀 `本机·` / `云端·`。

3. **请求分派**  
   - `llmSource=remote`：`chat_proxy` / agent-loop LLM → 企业（含本地项目时的 desk **转发**）。  
   - `llmSource=local`：`chat_proxy` 打 **同源 desk**；agent-loop 走 desk `streamViaLocalProvider` / Sally 分支；**文件仍跟 BackendScope**（本地项目写本机盘不受影响）。

4. **权限与提示**  
   - 企业策略若要求「外发必须走公司模型」，SKU A 不暴露 B；或 B 开启时 composer 显示「当前：本机模型（不经过企业审计）」灰色条。

5. **与「连了企业就不需要本地配置」的关系**  
   - **运维**：模型 Key 只维护在企业后台即可，桌面用户零配置。  
   - **例外**：内网分段、离线、本机 Ollama 等 → 由管理员在 desk 后台配好模型，用户在 B 档打开「本机模型」选用，**无需在桌面 UI 再填 API Key**。

### 验收补充

1. 企业桌面：登录企业 → 模型下拉仅企业列表；本机设置无 API Key 项。
2. **本地项目** 发 Agent 任务：文件改在本机；抓包 LLM 请求到 **企业域名** `chat_proxy`。
3. **云端项目**：LLM 与 loop 均在企业，与 enter Web 一致。
4. **（档位 B）** desk web-admin 已配本机模型 → 设置开启「本机模型」后下拉可选，且 `llmSource=local` 时 LLM 不打企业。

### 企业登录解锁本地 API（免 Sally 激活）

本地 desk server（`desk-chat/server`）认证收敛为**三级解析**（`plugins/auth.ts`），与 Sally 激活同构、server 侧单一真相：

```
resolveUserFromLicense（Sally 在线 token → 离线 license）→ server 侧企业会话 → 401
```

- **登录走本地 server**：前端不再直连企业登录，而是 `POST /auth/enterprise/login { url, email, password }`；server 代理企业 `/auth/login`，把 `{ url, token, email }` 存入 `~/.Sally/enterprise-session.json`（`service/enterprise-auth.ts`），并把 token 返给前端仅作 remote-scope 直连缓存在 localStorage。
- **本地 API 放行**：Sally license 校验失败后，auth 钩子验证 server 侧企业会话（调企业 `POST /api/user/check_state`，缓存 60s），通过则以 `version: 'enterprise'` 放行 `/api/*`。
- **会话同步**：前端启动时 `GET /auth/enterprise/state` 同步 token 缓存（server 明确无会话时清前端缓存；网络失败时不动）。
- **登出/过期**：remote scope 401 → 前端 `clearRemoteSession()` + `POST /auth/enterprise/logout`（两端同时清理）→ `desk_remote_auth_expired`；设置页登出同样双端清理。
- 未登录企业 / JWT 无效时行为不变（仍 401 提示激活）。
- 非 browser 消费方（MCP gateway、CLI、agent-loop 子进程）自动受益——认证是 server 全局态。


---

## Agent loop（执行环境，与模型解耦）

- **云端项目**：[`server-agent-loop-ui.tsx`](packages/chat-list/plugins/sally-chat/server-agent-loop-ui.tsx) 的 run 请求走 **BackendScope=remote**（整 loop 在企业）。
- **本地项目**：run 走 desk；LLM 按上一节 **LlmScope=remote** 在 desk 内转发（企业桌面已登录时）。
- 切换项目时：刷新 history/file；**模型列表在企业已登录时不随项目变**（仅 LlmScope 驱动）。

---

## 入口与认证（秘钥弹窗 → 分场景配置）

### 现状（消费版桌面）

[`license-setting/index.desk.tsx`](packages/chat-list/components/license-setting/index.desk.tsx) 在启动时 `checkKey()`：**无 `USER_TOKEN` 即 `setOpenLogin(true)`**，全屏 Dialog 阻断；支持 **在线激活**（`checkLicenseOnline` → desk `POST /auth/login` 代理 sally.bot）与 **离线激活**（`checkLicense` → RSA 秘钥）。顶栏未激活显示「激活」；已激活显示版本徽标。

[`chatContext`](packages/chat-list/store/chatContext.tsx) 发消息前 `checkAuth()`：`!user.isAuthenticated` 再次打开同一 Dialog。

目的：解锁 **Sally 公有云模型**（desk 代叫 `chat_proxy`），与 **本地项目 / 本地 agent-loop** 不是同一回事。

### 目标：三种凭据、两种产品形态

| 凭据 | 作用范围 | 存储键（建议） | UI 入口 |
|------|----------|----------------|---------|
| **Sally 许可秘钥**（在线/离线） | 本机 desk → sally.bot 模型与配额 | 现有 `USER_TOKEN` / license | 设置 →「Sally 云模型」（可隐藏） |
| **本地 desk 会话** | 本地 `get_projects`、本地 agent-loop、本机目录 | 可选 `DESK_SKIP_LICENSE` 下伪通过 | 无单独登录 |
| **企业服务器账号** | 远程 URL 下全部 `/api/*` | `remote-enterprise-token` + `remote-base-url` | 设置 →「企业服务器」+ 按需弹窗 |

**企业版桌面**（你的选型）：**未配远程 URL 时不必弹秘钥**即可用本地项目；**配置远程 URL 后**用 **邮箱 + 密码** 登录该企业站（复用 enter 的 [`loginByEmail`](packages/chat-list/service/auth) 逻辑，但 `baseUrl` 指向 Remote URL，非同源 desk）。

> 若产品仍希望「连企业服也要先输许可秘钥」，把秘钥仅放在「Sally 云模型」区块，与企业登录分离，避免一个输入框混两种语义。

### 启动与弹窗策略（替代「一进来就秘钥框」）

```mermaid
flowchart TD
  Start[打开桌面客户端]
  Edition{构建 SKU}
  Consumer[消费版 desk]
  Enterprise[企业版 desk]
  Main[进入主界面 本地默认项目]
  NeedLicense{使用 Sally 公有云模型?}
  LicenseDlg[弹窗: 在线/离线秘钥 现有 UI]
  NeedRemote{已保存 Remote URL 且选云端项目?}
  RemoteDlg[弹窗: 邮箱+密码 复用 LoginPanel.enter]
  Start --> Edition
  Edition --> Consumer
  Edition --> Enterprise
  Consumer --> NeedLicense
  NeedLicense -->|启动无 token| LicenseDlg
  NeedLicense -->|有 token| Main
  Enterprise --> Main
  Main --> NeedRemote
  NeedRemote -->|未登录远程| RemoteDlg
  NeedRemote -->|已登录| Chat[聊天/Agent]
```

**具体规则**

1. **企业版 desk**
   - 启动：**不**因缺 token 自动打开秘钥 Dialog（删掉或加 SKU 判断包住 `license-setting` 的 `checkKey` 自动 `setOpen(true)`）。
   - `checkUserState()`：本地 desk 在 `DESK_SKIP_LICENSE`（或等价配置）下返回 `isAuthenticated: true`，使 `checkAuth` 不挡本地聊天。
   - 用户点 **云端项目** / 点「连接企业服务器」/ 远程 API **401**：只弹 **企业登录**（新建 `login-panel/index.desk.tsx` 包装 enter 表单 + Remote `loginByEmail`）。
2. **消费版 desk**（保持现网）
   - 仍为启动无 token → 秘钥弹窗；在线/离线 Tab 不变。
3. **按需弹秘钥（两版共用）**
   - 用户选择 **Sally 托管模型** 且未激活 → 再打开秘钥 Dialog（`model-select` 或发消息前检测），而不是一进应用就挡。

### 设置页结构（推荐一个入口：侧栏「设置」/ 现有 LicenseSetting 扩展）

不增加第二个全屏门槛；把 **LicenseSetting Dialog** 拆成 **可主动打开的设置面板**（Dialog 或侧滑），默认 **不** 在启动时 open：

| 区块 | 内容 | 企业版默认 |
|------|------|------------|
| **企业服务器** | Base URL、测试连接、登录邮箱/密码、已登录显示账号与「退出云端」 | 展开 |
| **Sally 云模型** | 现有在线/离线秘钥、版本徽标、去官网引导 | 折叠或隐藏 |
| **通用** | 语言、主题（现有 LanguageSwitch 等） | 保留 |

顶栏状态（与 UI 设计一致）：

- 未配远程：`激活` 仅消费版显示；企业版显示 `设置` 或省略。
- 已配远程未登：`云端 · 未连接` 点击 → 设置-企业服务器。
- 已登远程：`云端 · user@corp` + 当前项目名称。

### 与 `UserContext` / `checkAuth` 的改造要点

- 拆分状态（或在 desk 的 `IUserState` 上扩展）：
  - `isAuthenticated`：**能否使用本地主流程**（企业版常为 true）。
  - `hasSallyLicense`：是否可用公有云模型（原 license 逻辑）。
  - `isRemoteAuthenticated`：`getRemoteToken()` 有效。
- `checkAuth`（发消息）：企业版本地项目 → 不拦；消费版仍看 `isAuthenticated`。
- `checkAuth` / 模型选择：若当前模型来源为 Sally 云且 `!hasSallyLicense` → `setOpenLogin(true)` 且 Dialog 默认 Tab「Sally 云模型」。
- 远程 401：`setOpenRemoteLogin(true)`，**不要**落到秘钥 Dialog。

### 实现落点（Phase 1 可与 backend-scope 并行）

- 新增 `components/settings-panel/index.desk.tsx`（或扩 [`license-setting/index.desk.tsx`](packages/chat-list/components/license-setting/index.desk.tsx)）：三块 Tab/Accordion。
- 新增 `login-panel/index.desk.tsx`：从 enter 拷贝精简，POST 打到 `getRemoteBaseUrl() + '/auth/login'`，成功 `setRemoteToken`。
- 修改 `userContext.desk.tsx`：`checkUserState` 分支 + 导出 `signInRemote` / `signOutRemote`。
- 修改 `license-setting`：`useEffect` 自动弹窗加 `isEnterpriseDesk`（`config/desk-edition.ts` 或构建注入 `process.env.DESK_EDITION`）。
- 可选服务端：[`desk-chat/server/src/routes/auth.ts`](desk-chat/server/src/routes/auth.ts) `DESK_SKIP_LICENSE=true` 时 `GET /user/check_state` 返回已激活占位用户。

### 用户路径示例

| 用户意图 | 操作 |
|----------|------|
| 只用本机文件夹 + 本地/自建 API Key | 企业版：开箱即用；消费版：可配置模型为自带 Key 后也可能需调整 `checkAuth` |
| 连公司 enterprise-chat | 设置填 URL → 邮箱密码 → 项目列表出现「云端」分组 |
| 继续用 Sally 公有云模型 | 设置 → Sally 云模型 → 在线/离线秘钥（与现流程一致） |

---

## 认证细节（按你的要求）

| 场景 | 本地 desk API | 远程 enterprise API |
|------|---------------|----------------------|
| 未配置 Remote URL | 企业版：可 skip license；消费版：license / checkUser | N/A |
| 已配置 Remote URL | 本地项目仍走 desk | **邮箱+密码** JWT；模型、agent-loop、file 均带 Bearer |
| Token 存储 | `USER_TOKEN`（Sally 许可） | `remote-enterprise-token` + `remote-base-url` |

实现：[`local/local.desk.ts`](packages/chat-list/local/local.desk.ts) 增加 `getRemoteToken` / `setRemoteToken`；远程 401 弹 **企业登录**；Sally 云 403/未激活弹 **秘钥** 区块。

**CORS**：enterprise [`origin: true`](enterprise-chat/CLAUDE.md)；Electron 从 `http://127.0.0.1:<desk-port>` 访问远程一般可行。若遇 cookie 依赖，优先 **Bearer 头**（与 enter SPA 一致），不依赖 `enterprise-auth` cookie。

---

## 后端改动（最小化）

**优先不做** desk-chat 反向代理（除非 CORS/内网策略强制同源）。

可选小改动（非必须）：
- desk-chat：若要做「免 license 的企业桌面版」，在 [`routes/auth.ts`](desk-chat/server/src/routes/auth.ts) 增加环境变量 `DESK_SKIP_LICENSE=true` 时 `checkUser` 始终通过（仅影响本地 API）。
- enterprise：无新接口；确保 file / agent-loop / history 与 desk 路由契约一致（你提到的 [`enterprise-chat/server/src/routes/file.ts`](enterprise-chat/server/src/routes/file.ts) 与 desk 对应路由保持同步——后续 diff 可放 CI）。

---

## 实施阶段

### Phase 1 — 可切换的请求域（MVP）
- `backend-scope.desk.ts` + `request.desk.ts`
- Remote 设置 + 登录 + token 存储
- `useProject.desk` 合并列表 + `project_changed` 更新 scope
- 验证：远程项目下列文件树、`agent-loop` 改服务端文件；本地项目仍写本机目录

### Phase 2 — 体验与模型
- 项目 UI 徽章、双默认项目文案、创建/删除规则
- 切换项目刷新会话列表与模型下拉
- MCP / file watch / 更新检查 URL 走 scope

### Phase 3 — 企业能力（按需）
- 远程协作项目成员/申请（复用 enter 组件的部分逻辑到 `.desk.tsx` 或条件编译）
- 文档工作区 / OnlyOffice（enter 专属，桌面访问远程文件时仅预览或 `openExternal`）

---

## 风险与对策

| 风险 | 对策 |
|------|------|
| 本地/远程 **同 projectId** 混淆 | 所有 API 调用前以 **active scope + id** 为准；UI 强制显示 backend 标签 |
| 并发请求跨 scope | 切换项目时 abort 进行中的 stream（`window.abort` / agent-loop cancel） |
| 远程 token 过期 | 401 → 清 token + 弹登录；列表隐藏远程项直至重登 |
| 两套用户身份不一致 | 产品层接受；远程以 enterprise 账号为准，本地 license 用户可不同 |

---

## 建议验收用例

1. 配置 Remote URL → 登录 → 远程项目列表出现且含协作 `shared` 项目。
2. 远程项目：发一句「列出根目录文件」→ agent-loop 在 enterprise 执行，文件树与结果一致。
3. 切回本地项目：agent-loop 写本机路径；history 显示本地会话，不串远程会话。
4. 远程项目：`chat_proxy` 流式正常；模型列表来自 enterprise DB。
5. 未登录远程：仅显示本地项目，设置页提示登录。

---

## 主要改动文件一览

- 新增：`service/backend-scope.desk.ts`、`utils/request.desk.ts`、`components/remote-server-settings.desk.tsx`（或扩 license-setting）
- 修改：`hook/useProject.desk.ts`、`types/api/user.ts`、`local/local.desk.ts`、`store/userContext.desk.tsx`、`project-panel/index.desk.tsx`、`file-list-viewer/index.desk.tsx`、`mcp/registry.desk.ts`
- 构建：仅 **sally-chat `webpack.desk*.js`** 产物部署到 desk-chat；enterprise 无需改即可被消费

---

## HTML 静态站点式预览（desk 对齐企业版）— 2026-11-09

客户端（desk）补齐企业版的「项目目录=静态站点」HTML 预览能力，并借此消除 `file-preview` 目录中不必要的 `.enter` 变体：

- **desk-chat server**：新增 `routes/workspace.ts`（`GET /workspace/:projectId/*`，MIME 表 + 路径穿越/symlink 防护 + 项目归属校验，鉴权与全局 hook 同链：Sally 许可 → 企业会话）；`plugins/auth.ts` 导出 `resolveRequestUser()`；`app.ts` 在 `/api` 之外注册（SPA fallback 之前）。本地项目无需 token（服务端会话鉴权）。
- **远程项目**：复用企业服务端已有的 `/workspace` 路由，iframe 直接跨源加载 `企业baseUrl/workspace/:id/...?token=<企业JWT>`，零服务端改动。
- **去变体（git mv）**：`html-plugin.enter.ts` → 统一 `html-plugin.ts`（workspace iframe 优先 + srcdoc 兜底）；`html-workspace-preview.enter.tsx` / `html-preview-annotator.enter.tsx` / `preview-workspace-context.enter.ts` / `preview-file-toolbar.enter.tsx` / `lucide-to-ofv.enter.ts` → 去后缀共享；`utils/workspace-file-url.enter.ts` → `workspace-file-url.ts`（base=企业 Web 同源）+ `workspace-file-url.desk.ts`（scope 感知 origin/token）；`hook/useColResizeDrag.enter.ts`、`components/col-resize-drag-shield/index.enter.tsx` → 去后缀。
- **跨源约束**：元素标注（框选→加入上下文）依赖 `iframe.contentDocument` 同源访问。`canAccessIframeDom()`：desk 本地项目可用，远程项目/企业 Web 返回相应值；跨源时标注自动禁用（预览本身不受影响）。
- `index.desk.tsx`：新增 HTML workspace 预览分支（HtmlWorkspacePreview，标注仅本地项目开启），保留 `.wikigraph` 与「用其他应用打开」；`index.enter.tsx` 仅更新 import，行为不变。
- 仅存变体：`html-preview-annotator` 已共享；目录内仅剩 `index.desk.tsx` / `index.enter.tsx` 入口壳与真正的平台差异组件（document-share-settings 等）。

## Bug 修复：本地/云端项目串列表与误删（2026-11-09）

**根因**：`userApi.*`（getProjects / addProject / removeProject / fileProjectPath）全部走 active BackendScope 路由。当前项目为云端时，这些"本地"调用被静默路由到企业服务器：
- 云端项目（如 test2）混进本地项目列表（`userApi.getProjects` 返回的是企业项目）。
- 在云端项目激活状态下删除/新建"本地"项目 → 实际打到企业服务器（按 id 可能误删云端项目）。

**修复**：
- `service/backend-scope.desk.ts` 新增 `withLocalScope(fn)`：临时强制 local scope 执行，结束恢复。
- `hook/useProject.desk.ts`：本地项目列表与默认项目 path 获取均包 `withLocalScope`；`tagLocalProjects` 增加防御过滤（丢弃带 remote 标记的条目）。
- `components/project-panel/index.desk.tsx`（本地面板）：addProject / getProjects / removeProject 全部 `withLocalScope`。
- `components/nav-left/project-list.desk.tsx`：本地删除/新建/fileProjectPath 包 `withLocalScope`；云端分支本就走 `postRemoteApi('/api/project/remove_project' | '/add_project')`（显式远端，不受 scope 影响），保持不变。

**删除隔离保证**：本地删除 → `withLocalScope(userApi.removeProject)` 只打 desk server（且 desk server 校验项目归属 email）；云端删除 → `postRemoteApi('/api/project/remove_project')` 只打企业服务器（企业端校验 owner）。两端互不可达。

## 预览工具栏统一（去除绝对定位浮层按钮）— 2026-11-09

`index.desk.tsx` 对齐企业版做法：不再用绝对定位的右上角按钮组（打开方式下拉 + 关闭 X），改用 open-file-viewer 的 `toolbar.actions` 自定义：

- `fileViewerToolbar`（与 `index.enter.tsx` 同构）：内置 zoom/rotate/download/fullscreen/print/search + 图标统一走 `lucide-to-ofv.ts`；自定义 action `sally-openwith`（ExternalLink 图标）与 `sally-close`（X 图标），order 与 enter 一致。
- `lucide-to-ofv.ts` 的 action 图标缓存扩展 `openwith: ExternalLink`。
- 「用其他应用打开」菜单改为 DOM 浮层：点击 toolbar action 后拉取应用列表（`fetchOpenableApps`），菜单锚定在 `.ofv-toolbar` 下方右侧，支持深色主题、点击外部/选择后关闭；空列表与错误文案保留。
- `ExcelRenderer` 分支传入 `onClose`（其自带的 PreviewFileToolbar 提供 close）；`.wikigraph` 虚拟预览不走 FileViewer，保留单个右上角关闭按钮。

## 修复：desk 预览工具栏图标导致 react-dom/server 崩溃（2026-11-09）

现象：`TypeError: Cannot read properties of undefined (reading 'getCurrentStack')`（react-dom-server-legacy.browser.development.js）。

根因：`lucide-to-ofv.ts` 原用 `react-dom/server` 的 `renderToStaticMarkup` 生成工具栏 SVG。desk webpack 将 `react` external 为全局 UMD（18.2.0），而 `react-dom/server` 子路径不在 externals 内、被整体打包（node_modules 18.3.1 dev 构建）——18.3.1 的 server 渲染器读取全局 React 18.2 内部的 `ReactDebugCurrentFrame.getCurrentStack` 不存在 → 运行时崩溃。企业版产物路径不同未暴露。

修复：`lucide-to-ofv.ts` 改为内联 lucide 图标节点数据（[tag, attrs] 数组，取自 lucide-react 0.294 源定义）手工拼接 SVG，彻底移除 `react-dom/server` 依赖；渲染结果（16px、stroke-width 1.5、currentColor）与原实现一致。产物已确认不再包含 react-dom-server-legacy。
