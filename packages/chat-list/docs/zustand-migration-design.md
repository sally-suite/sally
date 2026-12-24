# chat-list 状态管理 zustand 迁移技术方案

> 状态：方案草案（待评审）
> 范围：`packages/chat-list` 前端状态层；不改服务端、不改业务逻辑

## 1. 背景：当前四个结构性问题

### P1 · God Context + value 引用不稳定（渲染热点）
- `store/chatContext.tsx`（1157 行）/ `chatContext.enter.tsx`（1139 行）：单一 React Context，`ChatState` ≈70 个字段。
- Provider value 为每次 render 重建的 `context.current` 对象（chatContext.tsx L922-L1023 赋值、L1151 使用），无 useMemo。
- 消费者约 **220 个文件**：直接 `useContext(ChatContext)` 的 28 个 + 经 `hook/useChatState` 的 194 处 import（各端变体文件分别计入）。流式回复期间每个 token 触发 `updateMsg` → Provider 重渲染 → **全部消费者连带重渲染**（含 composer / chat-footer / chat-render / render-chart / render-python 等重组件）。`useContext` 无订阅粒度，没有逃生口。

### P2 · 平台文件对称双写
- `chatContext.tsx` ↔ `chatContext.enter.tsx` 90% 相同；`ChatState` 类型在 `types/plugin.tsx` 与 `types/plugin.side.tsx` 中 ×2；userContext 有 7 个平台变体（base/chat/desk/enter/office/side/wps）。
- 已产生真实漂移：`doNewChat` 在 desk 版不调 `plugin.stop()` 而 enter 版调用；`agentActivity` 仅 desk 版存在。
- 后果：任何状态逻辑修复需人工改两遍（近期「切换会话重复会话」bug 即同一段 effect 改两处）。

### P3 · status/typing 双真相源
- 会话运行状态同时存在于 `store/agent-run-state.ts`（per-session Map，正确）与全局 `status`/`typing`（「当前会话」的投影，单一值）。
- 两者的归属关系靠 `statusConversationIdRef` + `prevConversationIdRef` 手工追踪（chatContext.tsx L1102-L1131）。「非 done → done 自动保存」effect 在会话切换窗口期会把旧会话消息按新会话 id 写库——已复现为重复会话 bug。
- 根因：全局 status 这个状态模型本身有缺陷，ref 补丁只是掩盖。

### P4 · plugin 对象 mutation 与 React state 混用
- `plugin.conversationId` / `plugin.memory` / `(plg as any).stopped` 靠直接 mutation 修改，而 plugin 同时是 `setPlugin` 的 state。React 感知不到 mutation，处处需要 `pluginRef` 同步、切换时序靠 effect 顺序保证。
- 插件通过 `this.context.*` 命令式访问状态（sally-chat 的 setTyping/setStatus/chatTree/currentProject/markServerAgentRun 等），快照指向旧对象直到下一次渲染。

### 现有做对的部分（保留其模式）
- `agent-run-state.ts`：模块级 store + 订阅 + 变更检测防逐 token 重渲染——即手写的 zustand。
- `siteConfig` / `sidebar-subpage`：小而清晰，useMemo 完备，低频状态留在 Context 是合适的。

## 2. 目标 / 非目标

**目标**
1. 流式高频更新只重渲染订阅了对应切片的组件（消除 P1）。
2. 消除 chatContext / userContext / ChatState 的平台双写，平台差异收敛为注入配置（消除 P2）。
3. `activeSessionId` 成为一等状态；status/typing 改为 per-session 运行状态的派生投影，删除 ref 归属追踪（结构性消除 P3 一类 bug）。
4. `conversationId` / `memory` / `stopped` 移出 plugin 对象，plugin 退化为只读能力描述（消除 P4）。
5. 迁移过程每阶段行为等价、可独立验证、可回滚。

**非目标**
- 不引入 React Query 等服务端状态库；不做 SSR；不重写 useChatTree 树逻辑；不改会话同步协议（session-sync-core）；不改服务端。

## 3. 总体架构

### 3.1 store 划分（`packages/chat-list/store/`）

按「变更频率 + 变更原因」分片，低频合并、高频独立：

| Store | 内容 | 变更频率 | 消费者 |
|---|---|---|---|
| `session-store.ts` | `activeSessionId`、`messages`、`chatTree`、`viewMode`、`memoryBySession`（按 sessionId 存 memory）、`projectRefBySession`（会话所属项目引用，见 §5.5） | 高频（流式逐 token） | chat-render、composer、nav-left、chat-history |
| `run-store.ts` | per-session 运行状态（吸收 agent-run-state 的 Map）；只存 UI 态，**不存 BackendScope**（后端绑定见 §5.5）；selector `selectRunStatus(s, sessionId)` / `selectTyping(s, sessionId)`，「当前会话」投影由组合 hook `useActiveRunStatus` 提供 | 中频（run 生命周期） | composer 按钮、任务进度条、会话列表 |
| `agent-store.ts` | `plugins`、`pluginId`（当前 agent 的 id 而非对象）、`agentTools`、`colAgents`、`replies` | 低频 | agent 切换入口、commands |
| `composer-store.ts` | `text`、`placeholder`、`fileList`、`preview`、`dataContextItems`、`dataAsContext`、`mode`、`mute`、`outboundQueue` | 中频 | composer、chat-footer |
| `settings-store.ts` | `model`、`provider`、`enableThinking`、api/baseUrl（localStorage persist 中间件） | 低频 | 模型选择器 |
| `mcp-store.ts` | `gatewayUrl`、registry 实例（非序列化 ref 放 store 外模块变量） | 低频 | mcp-manager |
| `project-store.ts` | `currentProject`、`projects`、`projectsLoading`、`tasks` | 低频 | 项目选择器、task-progress-bar |
| `user-store.ts` | 统一 7 变体的用户/授权状态 | 极低频 | 登录面板、积分展示 |

约定：
- 每个 store 一个文件，导出 `useXxxStore`、actions、`resetXxxStore`；跨 store 依赖只允许 action 内调用其他 store 的 `getState()`，不允许 selector 级联订阅。
- 非序列化对象（MCPRegistry、AbortController、定时器 id）不放 store state，放同文件模块变量，store 只存引用可变的元数据。
- 所有 selector 命名为 `selectXxx` 纯函数，组件内 `useChatStore(selectXxx)`；返回新对象时必须配 `useShallow`。
- selector 只读所在 store。需要同时读两个 store 时（如「当前会话」的运行状态），在 chat-core 内写成组合 hook（见 §5），不在 selector 内级联订阅。

### 3.2 兼容层（迁移期核心机制）

```tsx
// store/chat-adapter.ts —— 长期保留的聚合入口（约 220 个消费者文件不可能一次迁完）
import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';

// 保持 useChatState() 签名与返回形状不变：未迁移的消费者零改动。
// useShallow 只能作用于单个 store 的 selector，跨 store 需分别取切片再拼接。
export function useChatState() {
  const session = useSessionStore(useShallow(selectSessionSnapshot));
  const run = useRunStore(useShallow(selectRunSnapshot));
  const agent = useAgentStore(useShallow(selectAgentSnapshot));
  // ... 其余 store 同理
  return useMemo(() => ({ ...session, ...run, ...agent /*, ...*/ }), [session, run, agent]);
}

// actions 的非 React 访问路径（插件、SSE 回调）
export const chatActions = {
  get appendMsg() { return useSessionStore.getState().appendMsg; },
  get setStatus() { return useRunStore.getState().setStatus; },
  // ...
};
```

- **消费者侧**：`useChatState()` 返回的仍是聚合对象，任一切片变化都会让它产生新引用——与现状 Provider 的重渲染范围等价。因此**状态搬进 store 本身不带来性能收益**，收益只来自组件改用精确 selector（§8 阶段 5）。未迁移组件行为不变，长期走 adapter。
- **插件侧（逃生舱保留）**：编排层（见 3.3）在每次 render 同步重建快照并赋给 `plugin.context`，与现状 `plugin.context = context.current` 时序一致；插件命令式访问不受影响。长期目标（阶段 6 之后）插件改用 `chatActions` / `getState()`，届时快照赋值可退化为按需。

### 3.3 编排层（原 ChatProvider 的业务 effects）

state 全部移入 store 后，ChatProvider 保留为纯编排组件（预计从 1157 行缩到 ~200 行），只承载副作用：
- `saveChatHistory` / `restoreSession` 流程（读 `getState()`，写 store actions）
- MCP registry 生命周期与 auth headers 恢复
- IndexedDB init、隐私检查、`loadAgents` / `loadProjects` 时机
- 语言 remount（`key={i18n.resolvedLanguage}`）时的 store 重置（见 §7-1/5；实际实现为 `store/chat-adapter.ts` 的 `useChatProviderReset`，在 render 期同步执行）
- 挂载 `NewChatConfirm` 等编排级 UI

`plugin.context = snapshot` 的赋值也留在这里。现状是在 effect 内赋值（`chatContext.tsx` L1044 / L1060 / L1069），不是 render 期间同步执行。注意：编排层自身必须订阅聚合快照（即调用 `useChatState()`）才会随状态变化重渲染并刷新快照；它只返回 `children`，重渲染成本可接受。

## 4. 消除双写（P2 方案）

### 4.0 前提：构建期差异与运行期差异分两层处理

本项目已有两层差异机制，迁移方案必须沿用它、而不是再造第三层：

| 层 | 机制 | 决定什么 | 现状代码 |
|---|---|---|---|
| 构建期 | webpack `resolve.extensions` 别名序（`webpack.desk/enter/mobile.config.js`，`.desk.tsx`/`.enter.tsx` 优先于通用文件） | 每端打包哪些 UI/服务变体（桌面端、企业端、插件端分开构建） | 各 `*.desk.tsx` / `*.enter.tsx` / `*.wps.tsx` 文件 |
| 运行期 | `service/backend-scope.ts` 全局 `activeScope`（local desk server ↔ remote 企业服 ↔ per-source 企业实例），随当前项目切换并派发 `backend_scope_changed` | 每个请求打到哪个后端、带哪套凭据；desk 连企业项目、企业端经 relay 连用户电脑端（`rewriteToRelayExec`）都在这一层完成 | `backend-scope.ts` + `request.desk.ts` 的 scope 解析 |

**原则**：
1. **状态层（zustand stores）完全 backend 无关**——messages / run 状态 / tree 是 UI 态，不感知后端拓扑；请求路由与凭据继续留在 service/request 层。迁移不得把 `BackendScope` 判断、baseUrl、token 逻辑搬进 store 或 selector。
2. **core 模块禁止 import 任何平台变体文件**（`*.desk.*` / `*.enter.*` / `*.wps.*`）；构建期差异由 webpack alias 在装配文件层消化，运行期差异一律通过注入的函数/adapter 表达（见 4.1）。core 中**不新增**构建期常量（不引入 `IS_MOBILE_BUILD` 一类的 DefinePlugin 开关），移动端已有常量仅限 backend-scope 内部使用。
3. `ChatCoreConfig` 中**依赖后端的字段**必须是运行时可解析的函数，不能是静态值——desk 的后端随项目动态切换，静态注入在 desk 混合模式下是错的。与后端无关的字段（`platform`、`docType`、`loadProjectsOnAuth`）可以是静态值。

### 4.1 chatContext：共享 core + 平台装配

```
store/
├── chat-core/                  # 平台无关：stores、编排 hooks、共享 effects
│   ├── session-store.ts
│   ├── run-store.ts
│   ├── ...（见 §3.1）
│   ├── use-chat-orchestration.ts   # 原 Provider 的 effects，参数化为 ChatCoreConfig
│   └── types.ts               # ChatState 拆为 slice 类型，唯一副本
├── chatContext.tsx             # desk/office/wps/side 装配：≤30 行
└── chatContext.enter.tsx       # enter 装配：≤30 行
```

```ts
// store/chat-core/types.ts —— 差异全部显式化为配置（均为函数，运行时可解析）
export interface ChatCoreConfig {
  platform: Platform;
  docType: DocType;
  /** enter 无隐私卡检查；desk/office 检查 SHOW_PRIVATE_STATE */
  checkPrivacy?: () => Promise<boolean>;
  /** MCP proxy：desk 用 getMcpProxyBaseUrl()，enter 用 SHEET_CHAT_SITE；
   *  desk 下需感知当前 scope（resolveScopeForGatewayUrl 已有现成实现） */
  mcpProxyBaseUrl: () => string | undefined;
  /** 切会话/新会话时 terminate 的取消逻辑：本地 agent-loop 取消本地 run，
   *  remote 项目取消企业服 run（按会话的项目引用路由，见 §5.5） */
  onTerminateRun: (sessionId: string) => void;
  /** loadProjects 触发时机（desk 不在 Provider 内加载） */
  loadProjectsOnAuth: boolean;
  /** 取某个会话所属的项目引用（session-store 的 projectRefBySession），
   *  由 service 层解析成请求 scope；store 与编排层都不持有 BackendScope */
  projectRefForSession: (sessionId: string) => ProjectSourceRef | undefined;
}
```

现状漂移点（doNewChat 的 stop 差异、agentActivity 字段差异）在阶段 3 统一时必须逐一核对：统一为 desk 行为或 enter 行为，写入配置而非两份代码。`ChatState` 聚合类型由 slice 类型组合生成，`plugin.side.tsx` 与 `plugin.tsx` 的副本收敛为 re-export。

### 4.2 userContext：7 变体 → 1 store + 平台 auth adapter

```ts
// store/user-core/create-user-store.ts
export function createUserStore(adapter: UserAuthAdapter) { /* zustand store 工厂 */ }

interface UserAuthAdapter {
  // desk：remote session 同步 + Sally license 互斥逻辑
  // enter：checkUser + key/token
  // office/wps/side/chat：各自的 checkUser/checkLicense 差异
  checkUserState: () => Promise<Partial<IUserState>>;
  activateLicense?: (key: string) => Promise<void>;
}
```

desk 的 remote session 探测、license 过期判定（`hasValidLicense`）等共享逻辑收进 user-core；平台文件只剩 adapter 实现。低风险路径：先做「store 化 + adapter」，Consumer（登录面板等）仍通过暂留的 UserContext adapter 读取。

## 5. 结构性修复 P3：status 派生化

1. `activeSessionId` 成为 session-store 的一等 state；`restoreSession` 只写它，不再先改写 `plugin.conversationId`。
2. run-store 持有 per-session 运行状态（沿用 agent-run-state 的字段与变更检测语义）。selector 只读 run-store，会话 id 由调用方传入；「当前会话」的投影用组合 hook 表达：
   ```ts
   // run-store 内：只依赖本 store
   export const selectRunStatus = (s: RunState, sessionId: string): IChatStatus =>
     s.states[sessionId]?.status ?? 'done';

   // chat-core 内：唯一允许同时读 session-store 与 run-store 的地方
   export function useActiveRunStatus(): IChatStatus {
     const activeSessionId = useSessionStore((s) => s.activeSessionId);
     return useRunStore((s) => selectRunStatus(s, activeSessionId));
   }
   ```
   composer 等只订阅 `useActiveRunStatus()`，切换会话自动获得正确投影，无需任何手工同步。
3. `setStatus`/`setTyping` 变为 run-store 的 action：写入「当前会话」（`useSessionStore.getState().activeSessionId`）对应的条目，插件 `this.context.setStatus('done')` 语义不变。
4. 自动保存改由 store subscription 触发（编排层挂一次），按会话 id 判断 run 结束，再判断是否为当前会话：
   ```ts
   useRunStore.subscribe((s, prev) => {
     for (const [sessionId, next] of Object.entries(s.states)) {
       if (prev.states[sessionId]?.running && !next.running) onRunEnded(sessionId);
     }
   });
   // onRunEnded(sessionId)：仅当 sessionId 等于 session-store 的 activeSessionId、
   // 且不在服务端单写者集合内时，触发保存
   ```
   删除 `statusConversationIdRef` / `prevConversationIdRef` 手工追踪；上次重复会话 bug 的存在条件被结构性移除。
5. **会话与后端的绑定**（补现状缺口；store 不持有 `BackendScope`，遵守 §4.0 原则 1）
   - 现状核实：agent-loop 的 cancel / status **已经按会话路由**，不读全局 `activeScope`——`service/agent-loop.ts` 的 `agentLoopDeskScope(sessionId)` 依据 `utils/desk-embedded-browser.ts` 写入 sessionStorage 的标记决定是否 `useLocalScope`。`saveChatHistory` 的单写者判断只看 `serverRunSessionsRef` 集合，与 scope 无关。
   - 仍存在的两个缺口（按代码推断，未实际复现）：
     1. 多企业源：标记只有「本地 / 其他」两态，非本地的请求最终落到全局 `getActiveBackendScope()`，切换到另一个企业源后 cancel / status 会打错服务器。
     2. 企业端连电脑端：`service/relay-scope.ts` 的 `rewriteToRelayExec` 读全局 `activeRelayScope`。在电脑端项目上发起 run 后切到云项目，cancel 请求不再被中继到电脑端。
   - 方案：session-store 为每个会话记录**可序列化的项目引用** `projectRefBySession[sessionId]`（复用 `ProjectSourceRef`；企业端的电脑端项目记 `deviceId`）。请求时在 service 层解析：
     - desk：`useScope: resolveScopeForSourceRef(projectRef)`（`backend-scope.ts` 已有，`request.desk.ts` 的 `useScope` 已支持按请求覆盖且不触发 `backend_scope_changed`）。
     - 企业端中继：请求层目前只有全局 `activeRelayScope` 和 `withRelayScope`，需要补「按请求指定中继目标」的能力。这是本方案唯一需要改请求层的点。
   - 持久化：store 是内存态，刷新即丢，而「刷新后 re-attach」是核心流程。`projectRefBySession` 需与现有 sessionStorage 标记同生命周期持久化；需先确认会话记录是否已带项目信息，若已带则直接从会话记录读取，不在 store 内另存。
   - `serverRunSessionsRef`（单写者集合）随之迁入 run-store 的 per-session 条目。

## 6. 结构性修复 P4：plugin 对象瘦身

- plugin 保留：`action`、`name`、`description`、`placeholder`、`quickReplies`、`onSend` 等能力定义（创建后不再 mutation）。
- 迁出：`conversationId` → session-store 的 `activeSessionId`；`memory` → `memoryBySession[sessionId]`；`stopped` → run-store 的 `cancelled`。
- `getPlugin()` / `pluginRef.current?.conversationId` 等读取点全部改为读 store；写入点改为 store action（`stopped` → `runStore.setCancelled(sessionId, v)`）。注意：`.conversationId = ` / `.memory = ` / `.stopped = ` 形式的赋值点全包约有 41 处，尚未逐个确认是否都指向 plugin 对象，动手前需先出一份清单，工作量以清单为准。
- 兼容期可在 plugin 对象上保留 `get conversationId()` getter 代理到 store，插件内 `this.conversationId` 读取不受影响（sally-chat/server-agent-loop-ui.tsx L125 等读取点零改动）。

## 7. 已知行为变更点（需要决策/验证）

| # | 现状 | 迁移后 | 决策 |
|---|---|---|---|
| 1 | 语言切换 `key={i18n.resolvedLanguage}` 使 Provider 重挂载，messages/tree 全部丢失 | store 是模块级，默认**保留**会话内容 | **已确认（2026-12-17）采用保守路径**：保持迁移前等价行为，remount 时显式重置（`useChatProviderReset`，render 期同步执行），不改为「保留会话」。若后续产品要求语言切换后留在原会话，再按本表下方「保留版」调整 |
| 2 | desk/enter `doNewChat` 的 stop 行为不一致 | 统一（建议采用 enter 版：terminate 时 `plugin.stop()`，后台模式保留流） | **已确认（2026-12-17）接受**：阶段 3 已统一落地于 `use-chat-orchestration.tsx` 的 `doNewChat`——terminate 调 `onTerminateRun`/`cancelAgentLoopRun` + `plugin.stop()` + 清 run 条目；background 保留 SSE，由 `isStaleRun` 守卫丢弃旧会话事件；三态确认框两端共用 |
| 3 | `agentActivity` 仅 desk 版存在 | 统一进 run-store，两端都有 | **已确认（2026-12-17）无副作用**：已迁入 run-store 并按当前会话派生，ChatState 同名字段保留。基线核实仓内无渲染消费方（仅写入方、类型与 i18n 文案，属对外 API 字段）；enter 新写入仅在 run 阶段切换时增加有限次编排层重渲染，非逐 token |
| 4 | 流式渲染范围缩小后，个别组件可能依赖了「被动全量重渲染」来刷新（如读 `getState()` 却没订阅） | 需排查已迁移组件中「读快照但渲染依赖滞后」的点 | **静态排查已完成（2026-12-17）**：组件内无 `getState()` 快照读取；`chatActions` 的动态字段渲染期读取仅 `markdown/image.outlook.tsx` 的 `plugins` 一处，已改为 `useAgentStore(s => s.plugins)`；其余 `chatActions` 读取为静态配置（platform/docType/tools）、模块单例（chat）或仅在事件/命令式回调中取值（currentProject、插件方法内解构）。剩余手动项：§9 的 Profiler 流式 render 次数对比需起开发环境人工验证 |
| 5 | Provider 重挂载时 React state 全部重建 | 模块级 store 默认保留 | **已确认（2026-12-17）按保守重置表执行**（见下），实际集合以 `useChatProviderReset` 为准 |

语言切换重挂载时的重置表（2026-12-17 确认的保守版＝迁移前等价行为；实现见 `store/chat-adapter.ts` 的 `useChatProviderReset`）：

| Store | 重挂载时 | 理由 |
|---|---|---|
| composer | 重置 | 输入中的草稿与旧会话绑定 |
| session（messages / chatTree / memoryBySession / projectRefBySession / activeSessionId） | **重置**（保守决策，与迁移前 useState 重建一致） | 内存消息清空；已持久化的会话记录与左侧会话列表不受影响，可从列表切回。「保留会话、重挂载后回到原会话」是后续可选的行为修复（见 #1），若启用则本行改为保留 |
| run | 保留 per-session 状态；仅清 per-instance 服务端单写者标记（`resetServerRunSessions`） | 后台 run 仍在执行，状态不能丢 |
| agent（plugins / plugin 等） | **重置**，随后由 loadAgents 重新填充 | 与迁移前 `useState([])` 初始化为空一致；enter 端首帧为空本就是既有行为 |
| project / user / mcp | 保留 | 重新加载会触发多余的请求；project 另有 localStorage `current_project` 与 mount 时 `loadProjects` 兜底 |
| settings | 保留 | 已持久化到 localStorage |

## 8. 迁移阶段（每阶段可独立验证、可回滚）

| 阶段 | 内容 | 验证 | 回滚 |
|---|---|---|---|
| 0 | 在 `packages/chat-list/package.json` 显式声明并安装 zustand（目前只是根 node_modules 里的间接依赖，仓库内没有任何 package.json 声明）；引入 vitest；建 `store/chat-core/` 目录与规范文档（selector/shallow/reset 约定） | `tsc --noEmit` + vitest 跑通 | 还原 package.json |
| 1 | 低耦合切片先行：composer-store、settings-store、project-store + chat-adapter；`useChatState()` 签名不变 | 行为等价冒烟。**本阶段没有性能收益**（见 §3.2） | 单 store 还原为 Context state |
| 2 | 高频切片：session-store（`activeSessionId` 一等化）、run-store（吸收 agent-run-state，**导出 API 逐一不变**：updateAgentRunState / getAgentRunState / isSessionRunning / removeAgentRunState / subscribeAgentRunStates / useAgentRunStates）、agent-store；状态所有权移交 | 全量行为等价冒烟：发消息/切会话/新会话/停止/后台运行/fork / MCP/模型切换 | 按阶段 git revert |
| 3 | 双写消除：core 提取 + enter/desk 装配文件（含 §7-2/3 漂移统一）；userContext 工厂化；会话绑定项目引用 + 请求层按请求指定中继目标（§5.5） | 四端（office/wps/desk/enter）+ 移动端冒烟；**混合后端专项**：① desk 上 local 项目发 run → 切到企业源 A 发 run → 切到企业源 B，前两个 run 各自 cancel / re-attach 打对后端；② 企业端上电脑端项目发 run → 切到云项目，原 run 的 cancel 仍中继到电脑端；③ 刷新后 re-attach | 按阶段 git revert |
| 4 | status 派生化：setStatus/setTyping 收编 run-store、删 ref hack、保存改 subscription | **重点回归**：输入消息后立即切会话（上次 bug 场景）、刷新后 re-attach、后台 run 结束后的保存 | 按阶段 git revert |
| 5 | 高频消费者先行迁移精确 selector：chat-render、composer、chat-footer、task-progress-bar；其余约 200 个文件按需分批，不设完成期限 | 每迁 1-2 个组件跑一次 Profiler 对比流式 render 次数 | 单组件还原 useChatState |
| 6 | plugin 瘦身（§6，先出赋值点清单）；插件 context 改走 `chatActions`（sally-chat 双文件同步改） | agent 会话全流程 + 插件命令式路径 | getter 代理保留 |

**最小可行版本（建议先落）**：阶段 0 → 阶段 2（session / run / agent 三个 store）→ 阶段 5 的四个高频组件。只有走到这一步，流式渲染范围才会真正缩小；其余组件继续走 adapter，行为不变。后续阶段按需推进。

## 9. 性能预期与度量

- 迁移前基线：React Profiler 记录「发送一条触发 200 token 流式回复的消息」期间 composer / chat-footer / chat-render / task-progress-bar 的 render 次数。
- 目标：流式期间仅「订阅了 messages 的消息渲染组件」重渲染；composer 输入框只在 `text`/`status` 变化时渲染；task-progress-bar 只在 `tasks` 变化时渲染。
- 会话列表沿用 agent-run-state 的变更检测思路（zustand selector 天然具备），逐 token 事件零渲染。

## 10. 测试计划

- **单测**：`packages/chat-list` 目前没有测试基础设施（`npm test` 输出 "Error: no test specified"），阶段 0 引入 vitest 后再补：各 store 的 action 纯逻辑（run-store 的状态迁移、session-store 的 reset、user-core 的 license 判定、按项目引用解析 scope）。zustand store 可脱离 React 直接测。
- **冒烟清单**（每阶段跑相关子集）：发消息 → 流式 → 完成；发送中切换会话（P3 回归）；新会话三态确认框；terminate / background 两种离开方式；页面刷新 re-attach；fork / switch branch；MCP 添加与调用；模型/参数切换；隐私卡（desk）；登录/登出/积分（user）；语言切换 remount（§7-1）；office / wps / desk / enter 四端各过核心链路。
- **渲染验证**：阶段 2 / 5 各做一次 Profiler 基线对比。

## 11. 风险与对策

| 风险 | 对策 |
|---|---|
| 迁移期 adapter 与 store 出现状态不同步 | 状态所有权一次性移交（阶段 2），adapter 只读不写；写路径全部走 store action |
| 依赖「被动全量重渲染」的隐性消费者（§7-4） | 迁移前 grep 每个消费者的字段使用清单；Profiler 对照 |
| `plugin.context` 快照时序回归 | 快照赋值保持「每 render 同步执行」与现状一致；插件改 `chatActions` 放最后阶段 |
| i18n remount 行为变化（§7-1） | 已确认走保守路径：`useChatProviderReset` 在 remount 时显式重置 composer/session/agent，行为与迁移前等价；「保留会话」留作后续可选修复 |
| 双写统一时的行为漂移处理不当 | §4.1 漂移清单逐项写决策，code review 对照 |
| 混合后端：切换企业源或从电脑端项目切到云项目后，原 run 的 cancel / re-attach 打到错误后端（现状缺口，按代码推断） | §5.5：会话记录项目引用，service 层按引用解析 scope / 中继目标；阶段 3 冒烟覆盖三类切换场景 |
| 项目引用只存在内存里，刷新后 re-attach 丢失路由信息 | §5.5：与现有 sessionStorage 标记同生命周期持久化，或直接从会话记录读取 |
| `useAgentRunStates` 改写后 Map 快照引用不稳定，破坏下游 useMemo 依赖 | 阶段 2 保证仅在状态变化时产生新 Map；导出 API 与引用语义逐一对照原实现 |
| core 误引平台变体文件或新增构建常量，破坏 webpack alias 分端构建 | 阶段 0 约定进 core/README；CI/脚本层 grep `chat-core/` 内的 `.desk.`/`.enter.`/`.wps.` import 与 DefinePlugin 常量 |
| 团队 selector 写法纪律（返回新对象忘 shallow） | 规范写进 chat-core/README；lint 层面可选 `eslint-plugin-zustand` |

## 12. 工作量概览

| 阶段 | 规模 | 性质 |
|---|---|---|
| 0 | 小（依赖声明 + vitest + 目录规范） | 机械化 |
| 1 | 小到中（3 个低耦合 store + adapter） | 机械化，无性能收益 |
| 2 | 大（3 个高频 store + 状态移交，核心工作） | 需细致回归 |
| 3 | 大（core 提取 + 会话绑定项目引用 + 请求层中继改造） | 需漂移清单核对，含一处请求层改动 |
| 4 | 中 | 逻辑重组，重点回归 |
| 5 | 四个高频组件为小到中；其余约 200 个文件量大，不设完成期限 | 机械化 |
| 6 | 待定（取决于赋值点清单） | 收尾 |

MVP 路径（§8：阶段 0 → 2 → 5 的高频四组件）独立于后续阶段交付价值；阶段 1 可与阶段 2 合并执行。
