# 文档协作 Agent 方案（前端循环 + 服务端协调）

> 与 [ai-office-tech-design.md](./ai-office-tech-design.md) 配套。  
> **项目首页**：企业服务端 agent-loop（与本文档独立的既有 enter 首页插件）。  
> **文档编辑页**：**前端** `ChatPluginBase` 循环（`plugins/document-agent/*`），与 only-chat 宿主插件工具链对齐。

---

## 1. 核心原则

| 场景 | Agent 引擎 | 改文档执行点 |
|------|------------|--------------|
| 项目首页 / 文件沙箱 | 服务端 agent-loop | `file_*`、shell 等 |
| 文档编辑页（OnlyOffice） | **前端循环**（按文档类型选 plugin） | **@AI 用户端** `Asc.plugin` / `@api/doc` |
| 无人在线整文件改写 | 服务端 DocBuilder（后续） | Document Server |

- **谁 @AI，谁在本地启动前端循环**；其他端 **不** `onReceive` 进 loop，只收聊天（经服务端会话同步，分阶段实现）。
- **文档变更**只在该用户编辑器里 `callCommand` 一次，**OnlyOffice 协同**同步给他人。
- **多人可并行**：两人 @AI 改 **不重叠范围**（range lease），服务端仲裁；重叠则排队或拒绝。

文档页 Agent 对外 **白牌**：`@docagent`（`DOCUMENT_AGENT_ACTION`），展示名 `Assistant`，代码与 UI 文案不含特定产品名。

### 聊天模式（Room / Solo）

| 模式 | 文档 OO 协同 | 文档线程 `document_thread` | AI 触发 |
|------|----------------|---------------------------|---------|
| **协作（room）** | ✅ | 上传 + SSE | 多人在档时需 `@docagent` |
| **仅 AI（solo）** | ✅ | 不挂载 `DocumentThreadSync` | 直接对话即可 |

- 进入时若 **uniqueEditors > 1**，右侧先选模式（`DocumentChatModeGate`）；仅自己在线则默认 room。
- 策略集中：`utils/document-collaboration.ts`（lease 仍按真实在档人数，与聊天模式无关）。
- 顶栏可切换 **协作 ⟷ 仅 AI**（`DocumentChatModeSwitch`）。

---

## 2. 架构图

```text
┌─────────────────────────────────────────────────────────────────┐
│ 文档编辑页（Web）                                                  │
│  左：OnlyOffice iframe   右：DocumentWorkspaceChat                  │
│         ▲                        │                               │
│         │ callCommand            │ 谁 @docagent → 该端 DocumentAgent* │
│         │                        │   → ChatPluginBase.onReceive   │
└─────────┼────────────────────────┼───────────────────────────────┘
          │                        │
          │                        ▼
┌─────────┴────────────────────────────────────────────────────────┐
│ enterprise-chat/server（协调层，逐步落地）                            │
│  • document/presence、resolve（已有）                                 │
│  • document/thread/messages — 文档会话消息广播                        │
│  • document/agent/start — 仅推给 executorUserId                      │
│  • document/lease — 并行改稿范围锁 { bookmark | §range | Tn }       │
└────────────────────────────────────────────────────────────────────┘
```

---

## 3. 前端 Plugin 分层（P1）

| 文件 | docType | 工具集 |
|------|---------|--------|
| `plugins/document-agent/doc.tsx` | `doc` | Word writer tools（与宿主 doc 插件集对齐） |
| `plugins/document-agent/sheet.tsx` | `sheet` | 表格工具集 |
| `plugins/document-agent/slide.tsx` | `slide` | 幻灯片工具集 |
| `document-agent-base.tsx` | — | 触发规则、`injectContext`、文档会话上下文 |
| `constants.ts` | — | `DOCUMENT_AGENT_ACTION = 'docagent'` |

按扩展名映射 **docType**（`doc` | `sheet` | `slide`）：`utils/oo-document-kind.ts`；服务端 `document/resolve` 返回同名字段 `docType`。

文档页使用 **嵌套 `ChatProvider`**（`components/document-workspace-chat`），`docType` 与 OO 类型一致。

---

## 4. 触发规则（前端 `shouldRunDocumentAgent`）

| 在线人数 | 用户消息 | 是否启动前端 loop |
|----------|----------|-------------------|
| ≤ 1 | 任意发给当前 Agent 的消息 | ✅ |
| > 1 | 含 `@docagent` | ✅ 仅发送者端 |
| > 1 | 普通聊天 | ❌ |
| 任意 | 非发送者 / 未收到 `document.agent.start` | ❌（后续与 server 对齐） |

**并行改稿（多人）**：每个 **写工具** 调用前按参数推断 scope（`§` / `T{n}` / `bm:`），`POST /document/lease/acquire`；只读工具不抢锁；无锚点的 mutator 使用短时 **整文档** 锁（单次 tool call）。冲突时工具返回跳过说明，由模型改范围或协调。实现：`utils/document-tool-lease.ts` + `DocumentAgentBase.handleTools`。

---

## 5. 与 only-chat 宿主插件对齐

- 工具定义：`packages/chat-list/tools/doc|sheet|slide`。
- 运行时：`@api/doc|sheet|slide` → only-chat `_share/add-on`（Plugin API）。
- **企业 Web 编辑页**：`sally-chat/static/_share/api/doc.ts` + `add-on/*`（自 only-chat 移植）；父页面通过 **DocsAPI `createConnector`（Automation API）** 驱动与插件相同的 `callCommand` / `executeMethod`（见 `onlyoffice-editor` + `onlyoffice-enterprise-connector.ts`）。需 Document Server **Developer** 版支持 Automation API。

---

## 6. 服务端接口（路线图）

| 接口 | 状态 | 说明 |
|------|------|------|
| `GET /api/document/resolve` | ✅ | 文件元数据 |
| `POST /api/document/presence` | ✅ | 在线人数 |
| `GET /api/document/thread/messages` | ✅ | 文档会话历史（SQLite `document_thread_messages`） |
| `POST /api/document/thread/message` | ✅ | 写入 + SSE 广播 |
| `GET /api/document/thread/events` | ✅ | SSE（`thread.message` / `agent.start`） |
| `POST /api/document/agent/start` | ✅ | 多人 @docagent 时广播执行端 sessionId |
| `GET /api/document/lease/list` | ✅ | 当前 scope 锁列表 |
| `POST /api/document/lease/acquire` | ✅ | 申请锁（冲突 409） |
| `POST /api/document/lease/release` | ✅ | 释放锁 |
| `GET /api/document/share/preview` | ✅ | 外链落地（登录） |
| `POST /api/document/share/create` | ✅ | owner 创建链接 |
| `POST /api/document/share/request` | ✅ | 访客申请编辑 |
| `POST /api/document/share/approve` | ✅ | owner 审批 |
| `POST /api/document/share/revoke` | ✅ | 撤销访客权限 |

---

## 7. 实施阶段

- **P1（当前）**：`document-agent` 三类型 plugin + 文档页嵌套 ChatProvider + 触发规则。
- **P2（当前）**：文档会话 API + `DocumentThreadSync` 多端聊天一致 + `agent/start` 广播；**线程消息落库** `document_thread_messages`；多人 `@docagent` 规则与 `documentBrowserSessionId` 防双端 loop；线程仅同步 **用户消息 + 每轮最终助手正文**（工具/思考本地）。
- **P2+**：项目访问申请 **设置按钮角标** + 数量增加时 **toast**（owner 轮询 `GET /project/access/requests`）；线程 upsert **同 session 才可更新**，防跨端覆盖 `authorEmail`。
- **P3（已完成）**：段落 / 表格锚点 / **Sheet A1 range** / **Slide** scope lease 并行；服务端 range 重叠检测；企业 Web OO `createConnector` → `doc-utils.runCommand`；`waitForOnlyOfficeDocumentApi` 防编辑器未就绪时跑 tool；sheet/slide `@api` + add-on（callCommand 沙箱约束）。
- **P4（文档分享，MVP 已合入）**：`#/share/d/:token` 外链；只读 / 可申请编辑；owner 审批；访客仅文档会话（不进项目群）。离线整文件改写暂用 office cli，不做 DocBuilder。  
  **生产级收尾**：见 [document-share-production-checklist.md](./document-share-production-checklist.md)（改一项勾一项）。
- **P4+**：统一消息中心（审批、协作、系统通知）。

---

### 项目共享（企业沙箱）

- 默认项目仍按用户隔离；**项目 owner** 可邀请已注册用户（`POST /api/project/members/add`）。
- **分享链接** `#/project/join/:projectId`：登录用户可申请访问（`POST /api/project/access/request`），owner 在项目设置中审批（`approve` / `reject`）；表 `project_access_requests`。
- 未授权用户直接访问文件/API 仍为 **404**（不泄露路径）；仅 share preview 接口在持有链接且已登录时返回项目名与申请状态。
- 成员通过同一 `projectId` + `filePath` 解析到 **owner 沙箱路径**（`service/project-access.ts`）。
- `get_projects` 返回自有项目 + `shared: true` 的协作项目。

---

## 8. E2E 验收清单（企业文档协作）

1. **项目共享**：owner 邀请成员；非成员打开 `#/project/join/:id` 申请 → owner 在项目设置审批 → 协作项目出现在对方项目列表。
2. **文档打开**：两用户同一 `projectId` + 文件路径进入文档工作区；presence 显示在线 ≥ 2。
3. **聊天同步**：A 发普通消息 → B 可见且带正确 **作者邮箱**；B 的 `@docagent` 回合在 B 本地有 tool，B 端仅看到 A 的用户句 + A 的最终助手回复（无半截 tool 流）。
4. **@docagent 单人规则**：仅 @ 发送者端跑前端 loop；`document/agent/start` 仅记执行端 session。
5. **并行 lease**：Word：`§3` / `§5` 可并行；争同一 `§3` → locked。Sheet：`Data!A1:C10` 与 `D1:F10` 可并行；重叠 range → locked。Slide：`slide:1` 与 `slide:2` 可并行。
6. **OnlyOffice**：正文变更经协同同步，不经 enterprise thread API。

---

## 9. 部署与迁移（简表）

| 步骤 | 命令 / 说明 |
|------|-------------|
| DB 迁移 | 启动 `enterprise-chat/server` 时 Sequelize sync / migrate，确保表：`document_thread_messages`、`project_members`、`project_access_requests` |
| 热更新 Docker | `npm run deploy:enterprise-docker` 或 `enterprise-chat/scripts/deploy-docker-hot.sh`（按环境变量配置镜像与 compose） |
| OnlyOffice | Document Server **Developer**（Automation API）；`nginx` 反代见 `enterprise-chat/nginx.conf` |
| 多实例 | 当前 presence / SSE fan-out / lease 为 **单进程内存**；水平扩展前需 Redis（路线图） |

*分支：`feature/ai-office-workbuddy`*
