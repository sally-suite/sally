# 内嵌浏览器与 Agent 操控方案

本文描述 Sally **desk-chat** 桌面端如何在应用窗口内嵌真实网页浏览能力，并让 **Node Server 上的 Agent Loop** 通过工具稳定操控同一浏览器实例。读者假设已熟悉 `electron/`、`server/src/services/agent-loop/` 与 `packages/chat-list` 的 desk 构建（`webpack.desk.config.js`、`.desk.tsx` 优先级）。

## 1. 背景与目标

### 1.1 背景

- 桌面壳为 **Electron 32**：`electron/main.js` 启动 **Fastify 子进程**（`ELECTRON_RUN_AS_NODE=1`），主窗口加载 `https://127.0.0.1:<port>` 上的 Sally UI。
- **Agent 循环**在子进程执行（`server/src/services/agent-loop/loop.ts`），工具以服务端注册为主；MCP 工具已通过 `tools/mcp.ts` 并入同一循环。
- 协议上已预留 **前端工具**：`frontend.tool.request` → `pending.ts` → `POST /api/agent-loop/respond`；客户端 `chat-list/service/agent-loop.ts` 支持 `frontendTools` 与 `onFrontendTool`，但 sally-chat 主路径尚未接入浏览器类工具。
- 当前 **无** 内嵌浏览区域：`shell:openExternal` 仅打开系统浏览器，不满足「应用内可见、Agent 与用户同一页面」的场景。

### 1.2 目标

| 编号 | 目标 |
|------|------|
| G1 | 在 Sally 窗口内提供可布局的 **内嵌浏览区**（非仅 headless）。 |
| G2 | **Server Agent Loop** 能通过工具完成导航、读页、点击、输入、截图等操作。 |
| G3 | Agent 操控的页面与用户在嵌入区看到的 **同一 WebContents**（共驾 / handoff 可后续加强）。 |
| G4 | 与现有 **sessionId**、SSE 事件流、工具审批（shell 等）风格一致；浏览器工具可纳入权限策略。 |
| G5 | 分阶段交付：先 MVP，再会话隔离、持久 profile、与 MCP 对齐。 |

### 1.3 非目标（首期）

- 不替换现有 `web_fetch` / MCP 里的通用 HTTP 抓取（只读、无交互仍走原路径）。
- 不在 **聊天 Renderer** 内用 `<iframe>` 承载可被 Agent CDP 稳定控制的页面（安全与隔离不足）。
- 首期不实现完整「多 Agent 并排多浏览器」产品（可预留 session 级单实例）。
- 不 fork 整套第三方浏览器产品（AI Browser、Aa Browser 等）替换 Sally 壳。

## 2. 现状架构摘要

```text
┌─────────────────────────────────────────────────────────────┐
│ Electron Main (electron/main.js, window.js, preload.js)      │
│   BrowserWindow → 加载 https://127.0.0.1:PORT (Sally UI)     │
│   spawn Fastify 子进程 (electron/server.js)                   │
└────────────────────────────┬────────────────────────────────┘
                             │ HTTP/SSE
┌────────────────────────────▼────────────────────────────────┐
│ Fastify 子进程 (server/)                                     │
│   POST /api/agent-loop/run  →  loop.ts                       │
│   工具: server tools + mcp__* + (可选) frontend tools        │
└────────────────────────────┬────────────────────────────────┘
                             │ SSE: frontend.tool.request (可选)
┌────────────────────────────▼────────────────────────────────┐
│ Renderer: webpack desk 包 (sally-chat / chat-list *.desk)    │
└─────────────────────────────────────────────────────────────┘
```

关键约束：**CDP / `webContents.debugger` 仅适合在 Main 或受控的 `WebContentsView` 上使用**；子进程无法直接 IPC，需 **loopback 信道**。

## 3. 方案比选

| 方案 | 简述 | 内嵌 UI | Server Loop 驱动 | 与现有代码贴合 | 结论 |
|------|------|---------|------------------|----------------|------|
| A | MCP Playwright 仅跑在 Server/MCP 网关（headless） | 否 | 是 | 高（`tools/mcp.ts`） | **辅助**：后台任务，非主方案 |
| B | Main `WebContentsView` + CDP；子进程 HTTP 调 Main | 是 | 是 | 中（需 bridge） | **主推** |
| C | `frontend.tool.request` + preload IPC → Main CDP | 是 | 间接（经 Renderer） | 高（协议已有） | **PoC / 过渡** |
| D | Renderer `<webview>` / iframe + DOM 脚本 | 表面是 | 弱 | 低 | 不推荐 |
| E | 外置 CLI（如 seed `agent-browser`）经 shell 工具调 | 否 | 经 `run_cli` | 中 | 运维/高级用户可选，非内嵌 |

**选定策略：以方案 B 为终态，允许用方案 C 做两周内可演示的垂直切片，接口面向 B 收敛。**

参考开源模式（不直接依赖其 UI 栈）：

- [browser-use/desktop](https://github.com/browser-use/desktop)：Main 内 `WebContentsView` + CDP + 进程内 Agent。
- [electron-browser-surface](https://github.com/Simon-He95/electron-browser-surface)：可复用的 Main CDP 与 WebContentsView 生命周期。

## 4. 目标架构（方案 B）

```text
┌──────────────────────────────────────────────────────────────────┐
│ Electron Main                                                     │
│  ┌─────────────────────┐    ┌─────────────────────────────────┐ │
│  │ BrowserWindow       │    │ WebContentsView (agent browser)  │ │
│  │  (Sally React UI)     │    │ 叠放：由 setBounds 对齐 desk 面板 │ │
│  └──────────┬──────────┘    └───────────────┬─────────────────┘ │
│             │ IPC (bounds/visible/focus)     │ webContents.debugger│
│             │                                │                     │
│  ┌──────────▼────────────────────────────────▼─────────────────┐ │
│  │ BrowserBridgeService (127.0.0.1 only, 共享 secret token)    │ │
│  │  POST /v1/sessions/:sessionId/navigate|snapshot|click|...    │ │
│  └──────────▲──────────────────────────────────────────────────┘ │
└─────────────┼────────────────────────────────────────────────────┘
              │ fetch (loopback)
┌─────────────┴────────────────────────────────────────────────────┐
│ Fastify 子进程                                                    │
│  tools: browser_navigate, browser_snapshot, browser_act, ...      │
│  loop.ts → execute → BrowserBridgeClient                         │
└──────────────────────────────────────────────────────────────────┘

Renderer (.desk.tsx)
  AgentBrowserPanel → ResizeObserver → ipc invoke('browser:setLayout', rect)
  可选：展示 URL/标题/「用户接管」按钮（不执行 CDP）
```

### 4.1 设计原则

1. **浏览器所有权在 Main**：创建、销毁、`WebContentsView` 与 CDP 会话均在主进程。
2. **工具执行在 Server**：Agent Loop 不迁回 Main；通过 **仅本机监听** 的 HTTP API 调用（或后续 Unix domain socket），请求头带启动时注入的 `BROWSER_BRIDGE_TOKEN`。
3. **布局在 Renderer**：React 只报告矩形与可见性；不持有 `webContents`。
4. **Session 对齐**：`sessionId`（与 `getServerSessionId()` 一致）映射最多一个 browser 实例；新会话可 lazy-create。
5. **快照优先**：工具返回 **可访问性树 / 结构化 ref**（对齐 Playwright MCP 风格 YAML），截图作为补充字段，控制 `TOOL_RESULT_CAP`（`loop.ts` 已有 8000 截断）。

## 5. 模块划分与目录建议

| 模块 | 位置 | 职责 |
|------|------|------|
| BrowserBridge（Main） | `desk-chat/electron/browser/` | `WebContentsView` 池、CDP 封装、loopback HTTP server、IPC handlers |
| Bridge 客户端 | `desk-chat/server/src/lib/browser-bridge/` | 子进程内 `fetch` 封装、超时、错误码 |
| Agent 工具 | `desk-chat/server/src/services/agent-loop/tools/browser/` | `browser_*` 注册到 `registry`；在 `tools/index` 侧载 |
| Desk UI | `packages/chat-list/components/agent-browser/index.desk.tsx` | 分屏/侧栏嵌入、bounds 上报、只读状态展示 |
| Preload API | `desk-chat/electron/preload.js` | `electronAPI.browser.setLayout`, `navigate`, `getZoom` / `setZoom`（`WebContents.setZoomFactor`，50%–300%） |
| 配置 | 环境变量 / `~/.Sally` | bridge 端口、token、默认 userData 子目录 |

首期可不引入 `electron-browser-surface` 依赖，先内联最小 CDP；稳定后再抽库或替换为 MIT 依赖。

**单实例**：每个主窗口仅一个 `WebContentsView`；UI 固定 sessionId `sally-desk-embedded-browser`，Agent loop 的 conversation sessionId 在 Main 中别名到同一视图（避免刷新后 `sally-default` 与真实 chat id 各建一层）。

**同页打开**：`setWindowOpenHandler` 拦截 `window.open` / `target="_blank"`，在嵌入层 `loadURL` 而非弹新窗，保证 `browser_snapshot` 与搜索结果点击一致。

## 6. Main ↔ Server 桥接 API（草案）

监听：`127.0.0.1:<BROWSER_BRIDGE_PORT>`（默认可由 Main 选可用端口，写入子进程 env：`SALLY_BROWSER_BRIDGE_URL`、`SALLY_BROWSER_BRIDGE_TOKEN`）。

所有请求：`Authorization: Bearer <token>`。

### 6.1 会话

| 方法 | 路径 | 说明 |
|------|------|------|
| PUT | `/v1/sessions/:sessionId` | 创建或附着 browser（lazy）；可选 `partition` 持久 cookie |
| DELETE | `/v1/sessions/:sessionId` | 关闭并释放 view |
| GET | `/v1/sessions/:sessionId` | 状态：`url`, `title`, `loading` |

### 6.2 操作（供模型工具映射）

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `.../navigate` | `{ url }` |
| POST | `.../snapshot` | 返回 `{ format: 'a11y-yaml', tree, refs }`；可选 `screenshot` base64（限大小） |
| POST | `.../act` | `{ action: 'click'|'fill'|'press'|'scroll', ref?, text?, key? }` |
| POST | `.../evaluate` | 受限表达式（首期可禁用或白名单） |

错误响应统一 JSON：`{ error: { code, message } }`，工具层转为 `Error: ...` 字符串进入 `tool.result`。

### 6.3 Renderer IPC（仅布局）

| IPC | 方向 | 载荷 |
|-----|------|------|
| `browser:setLayout` | Renderer → Main | `{ sessionId, x, y, width, height, visible }` |
| `browser:handoff` | Renderer → Main | 用户点击「我来操作」：暂停 bridge 写入类操作（可选 Phase 2） |

## 7. Agent Loop 集成

### 7.1 服务端工具（终态）

在 `server/src/services/agent-loop/tools/browser/` 注册例如：

- `browser_navigate` — `{ url: string }`
- `browser_snapshot` — `{ interactiveOnly?: boolean }`
- `browser_click` — `{ ref: string, sensitive?: boolean }`
- `browser_type` — `{ ref: string, text: string, submit?: boolean, sensitive?: boolean }`
- `browser_close` — `{}` 隐藏嵌入浏览器与预览列（不删 history/bookmarks）

`SallyServerAgentLoop.tools`（或配置层）增加工具名；系统提示中说明：浏览器工具仅作用于当前会话嵌入页。

工具 `execute` 内：

1. 从 `RunToolContext` 取得 `sessionId`（若尚无，在 `AgentRunBody` / loop 构造处传入）。
2. 调用 `BrowserBridgeClient`。
3. 结果字符串化；过大时依赖现有 `truncateToolContent`。

### 7.2 前端工具（PoC 可选）

若首期希望 **不改子进程 env / 不起 HTTP bridge**：

1. `runAgentLoop` 传入 `frontendTools` 定义与 `onFrontendTool`。
2. Handler 内 `window.electronAPI.browser.*` → Main CDP。
3. 局限：依赖 Renderer 处理 SSE 行、窗口销毁时易失败 → **仅作验证**，API 形状与 6.2 保持一致，便于迁到 B。

### 7.3 事件与可观测性

- 可选 SSE：`browser.navigated` / `browser.snapshot` 摘要推给 UI（非必须进模型上下文）。
- Trace：工具调用已记入 JSONL；snapshot 只记 hash/URL，不记整棵树（体积）。

## 8. UI 集成（desk）

1. 在 `packages/chat-list/components/view-toggle` 或主导航增加 **「Agent 浏览器」** 视图（实现文件 `*.desk.tsx`）。
2. 面板挂载时向 Main 注册 `sessionId` 对应 layout；卸载时 `visible: false`（可不 destroy browser，保留会话态）。
3. 与 `server-agent-loop-ui.tsx` 同会话 `sessionId` 绑定。
4. webpack：`webpack.desk.config.js` 已优先 `.desk.tsx`，新组件放在 `chat-list` 下即可。

## 9. 安全

| 项 | 措施 |
|----|------|
| Bridge 暴露面 | 仅 `127.0.0.1`；随机 token；拒绝无 token 请求 |
| 导航策略 | 仅 `http:`/`https:`；禁止 `file:`；默认禁止 localhost / 私网（`SALLY_BROWSER_ALLOW_PRIVATE=1` 仅开发）；支付类 URL 在 workspace-write 下需审批 |
| Snapshot | 启发式打码 `password`/`token` 等键值 |
| Handoff | 用户从收藏/历史打开 URL 或点预览区 **You/Agent** 切换时暂停 Agent `act` |
| Cookie 分区 | 按 `projectId` 使用 `persist:sally-browser-project-{id}` partition |
| CDP `evaluate` | 默认关闭或需「危险权限」与 shell 审批同级 |
| 与子进程隔离 | 即使 Server 被 RCE，bridge 仍只能操控本机已创 browser，不扩大为任意进程执行 |
| 用户可见 | 所有 Agent 导航在用户可见嵌入区展示（除非后续显式 headless 模式） |
| 与 React 弹窗叠层 | `WebContentsView` 在原生层，高于主窗口 HTML；Modal 打开时临时 `hideAll`，关闭后 `sally:browser-layout-resync` 恢复 layout（见 `useDeskBrowserOverlaySuppression`） |

## 10. 与 MCP Playwright（方案 A）的关系

- 可在 MCP Gateway 增加 **builtin playwright-mcp**（headless），用于 CI 式抓取、无需内嵌 UI 的任务。
- **与嵌入浏览器分离 profile**：避免同一 cookie 被两路同时写。
- 长期可统一 **snapshot/ref 文案** 与工具描述，降低模型切换成本。

## 11. 分阶段实施

### Phase 0 — 骨架（3–5 天）

- Main：`WebContentsView` 单例 + `navigate` + `snapshot`（纯文本/a11y 简化版）。
- Loopback HTTP + env 注入子进程。
- Server：`browser_navigate`、`browser_snapshot` 两个工具。
- Desk：最小面板 + `setLayout` IPC。

**验收**：用户开嵌入区，对话中让 Agent「打开 https://example.com 并读出标题」，trace 有 tool 记录。

### Phase 1 — 可交互（1–2 周）

- `browser_click` / `browser_type` / 错误重试提示。
- Session 生命周期：`browser_close` / 关预览回收为 `about:blank`；隐藏空闲默认 15 分钟后 `about:blank`（`SALLY_BROWSER_IDLE_MS`）。
- Snapshot：导航就绪等待（≤8s）+ 脚本超时（18s）；工具结果仍由 `TOOL_RESULT_CAP` 截断。

### Phase 2 — 共驾与策略

- Handoff：用户操作时暂停 Agent act。
- 权限：`read-only` 仅 navigate/snapshot/close；普通 click/type 直接执行。`sensitive: true` 不执行该步，聊天里提示用户在页面自行输入账号、密码或支付信息。支付类 navigate 在 workspace-write 下仍走审批卡；`full-access` 只跳过该导航审批，不跳过 sensitive 提示。会话级「本会话不再询问」只作用于浏览器导航审批。
- Handoff：用户操作用 `browser:setHandoff` / 预览顶栏切换；Agent `navigate`（`agent:true`）自动恢复。
- 可选：`partition` 持久登录；与 skill `agent-browser` 文档互链（CLI 仍走 `run_cli`，不混用同一 session）。

### Phase 3 — 可选增强

- 评估引入 `electron-browser-surface` 减少 CDP 维护。
- 与 MCP Playwright 工具 schema 对齐；双通道配置开关。

## 12. 风险与开放问题

| 风险 | 缓解 |
|------|------|
| Main 与子进程启动顺序 | Bridge 在 `setupDualServer` resolve 后再 spawn，或将 port/token 通过 env 传入 |
| macOS 窗口叠层 / 全屏 | 参考 DSH `ui-layout` 右栏与 fullscreen 处理；隐藏 browser 时 `setVisible(false)` |
| `TOOL_RESULT_CAP` 过小 | snapshot 默认 `interactiveOnly`；大页分页 ref |
| Electron 升级 | 锁定 WebContentsView API；升级在 Phase 1 后做回归 |

**待产品确认**

1. 浏览器面板默认布局：右侧分屏 vs 独立 Tab。
2. 是否允许 Agent 在无嵌入面板打开时自动弹出面板。
3. 多 conversation 切换时 browser 是保留还是挂起。

## 13. 相关代码索引

| 说明 | 路径 |
|------|------|
| Agent 循环 | `server/src/services/agent-loop/loop.ts` |
| 前端工具挂起 | `server/src/services/agent-loop/pending.ts` |
| MCP 工具桥 | `server/src/services/agent-loop/tools/mcp.ts` |
| SSE 与 respond | `packages/chat-list/service/agent-loop.ts` |
| Server 侧聊天插件 | `packages/chat-list/plugins/sally-chat/server-agent-loop-ui.tsx` |
| Electron 主进程 | `electron/main.js`, `electron/window.js`, `electron/server.js` |
| Desk 构建 | `sally-chat/webpack.desk.config.js` |
| 外部 CLI skill（非内嵌） | `seed/skills/agent-browser/SKILL.md` |

---

**文档状态**：Phase 0 已落盘；Phase 1 交互层已实现（2025-12-13），会话超时/Handoff 仍属 Phase 2。

| 项 | 状态 | 路径 |
|---|---|---|
| Main loopback bridge + `WebContentsView` | 完成 | `electron/browser/bridge.js` |
| `POST …/snapshot`（`text+refs`，`data-sally-ref`） | 完成 | `electron/browser/bridge.js` |
| `POST …/act`（click / fill / press） | 完成 | `electron/browser/bridge.js` |
| env 注入子进程 | 完成 | `electron/main.js`, `electron/server.js` |
| Bridge client（navigate / snapshot / act） | 完成 | `server/src/lib/browser-bridge/client.ts` |
| `browser_navigate` / `browser_snapshot` | 完成 | `server/src/services/agent-loop/tools/browser.ts` |
| `browser_click` / `browser_type` | 完成 | `server/src/services/agent-loop/tools/browser.ts` |
| `browser_close` | 完成 | 隐藏 WebContentsView + 收起 UI 预览列 |
| Desk 面板 + layout IPC | 完成 | `components/agent-browser/agent-browser-panel.desk.tsx`, `preload.js` |
| 工具池（desk + `electronAPI.browser`） | 完成 | `plugins/sally-chat/index.tsx`, `server-agent-loop-ui.tsx` |
| 项目来源 `typeId: browser` | 完成（v0） | `project-sources/plugins/browser/` |
| Snapshot 就绪等待 + 超时 | 完成 | 就绪 ≤8s，`executeJavaScript` ≤18s，超时 504 |
| 关闭/空闲回收 | 完成 | `browser_close` / `hideSession` → `about:blank`；隐藏闲置 15min（`SALLY_BROWSER_IDLE_MS`） |
| 工具结果截断 | 完成 | Agent loop `TOOL_RESULT_CAP` |

**验收（手测）**

1. Phase 0：添加 Browser 来源 → 打开面板 →「打开 https://example.com 并读出标题」→ 嵌入区可见 + trace 有 `browser_*`。
2. Phase 1：同一 session 先 `browser_snapshot`，对某个 `e*` ref 调用 `browser_click` 或 `browser_type`（可加 `submit`）→ act 成功后再 snapshot 验证页面变化。

### 故障：`embedded browser not running`

| 现象 | 原因 | 处理 |
|------|------|------|
| `browser_navigate` 报错后 Agent 用 `open` 打开系统浏览器 | Agent 跑在**无 bridge** 的进程（远程企业 backend、纯 Web） | 切 **本地项目** + Sally **桌面端**；添加并打开 **Browser** 来源面板 |
| 本地 desk 仍报错 | 子进程未拿到 env | 完全退出 Sally 重启；检查 `~/.Sally/browser-bridge.json` 与 Main 日志 `[browser-bridge] listening` |
| 工具列表无 `browser_*` | 当前 scope 非 local 或非 Electron | 预期行为：`canRegisterDeskBrowserTools()` 为 false |

实现：`browser-bridge.json` 落盘 + server 读文件兜底；`GET /api/browser-bridge/status`；带 `browser_*` 的 run 强制 `useLocalScope`（`desk-embedded-browser.ts`）。

### 项目 `browser/` 历史（收藏夹式）

| 路径 | 说明 |
|------|------|
| `browser/history.txt` | 访问历史，每行：`[ISO8601] URL — **页面标题**`；**同一 URL 只保留最近一次**（再次访问会更新时间/标题）；**最多 500 条**（自动删最旧） |
| `browser/bookmarks.txt` | 用户收藏，每行：`URL — 标题`；**最多 200 条**（满时需先删再收藏） |
| `browser/README.txt` | 格式说明（首次访问自动创建） |

- **Browser 来源布局**（与 Wiki/Zotero 一致）：侧栏 `LibraryPanel` = 收藏 / 历史；中间预览区 `PreviewPanel` = `WebContentsView`。
- **API**：`GET/POST /api/browser/bookmarks`，`POST /api/browser/bookmarks/remove`。
- **Agent**：`browser_*` 时在**聊天首页**仅打开中间预览列嵌入浏览器（无 Browser 侧栏，与文件/Wiki 从聊天打开一致）；在文件/其他来源库路由则用 `openWorkspacePreview`；若当前在 Browser 来源路由则先回到聊天首页再打开预览。手动进入 `/source/:browserId` 仍保留收藏/历史侧栏。
- **API**：`GET /api/browser/history?projectId=&q=`；UI 从收藏/历史打开 URL 时走 Electron IPC `browser:navigate`（不经 bridge token），再 `POST /api/browser/history/record` 写历史；Agent 仍经 `POST /api/browser/navigate` → loopback bridge。