# store/chat-core —— 平台无关状态核心

本目录承载 chat-list 状态管理向 zustand 迁移后的**平台无关核心**：zustand stores、纯函数 selectors、跨 store 组合 hooks 与 reset 逻辑。

完整背景与分阶段计划见 [../../docs/zustand-migration-design.md](../../docs/zustand-migration-design.md)。本文件只写落地时必须遵守的约定。

## 1. 硬性边界（违反会破坏四端分开构建）

1. **状态层完全 backend 无关**：store/selector 只描述 UI 态（messages、run 状态、tree、表单等）。禁止 import `service/backend-scope`、`utils/request*`、`service/relay-scope` 等负责请求路由、baseUrl、token、中继的模块；后端拓扑判断留在 service/request 层。
2. **禁止 import 平台变体文件**：`*.desk.*` / `*.enter.*` / `*.mobile.*` / `*.wps.*` / `*.side.*`。构建期差异由 webpack `resolve.extensions` 在平台装配层消化。
3. **不新增构建期常量**：不引入 `IS_MOBILE_BUILD` 一类的 DefinePlugin 开关。运行期差异一律通过 `ChatCoreConfig` 注入的函数/adapter 表达；依赖后端的字段必须是运行时可解析函数，不能是静态值。
4. 会话与后端的绑定只存**可序列化的项目引用**（`projectRefBySession[sessionId]`，复用 `ProjectSourceRef`），store 不持有 `BackendScope` 实例。

## 2. 文件与命名

- 一个 store 一个文件：`xxx-store.ts`（如 `session-store.ts`、`run-store.ts`），同目录按需放 `xxx-selectors.ts` / 组合 hooks。
- 每个 store 导出：
  - `useXxxStore`：React 订阅入口（`create<State>()(...)`）；
  - `selectXxx`：纯函数 selector，入参为该 store 的 state；
  - actions：命名用动词（`appendMsg`、`setStatus`、`resetXxxStore`）；
  - `resetXxxStore()`：把该 store 恢复到初始 state（语言切换 remount、测试隔离都会用到）。
- 非序列化对象（`AbortController`、定时器 id、MCPRegistry、SSE 句柄）**不进 store state**，放同文件模块级变量；store 只存可序列化的元数据与引用 id。
- **store 只放状态、纯 setter 与 localStorage 持久化**。带副作用的写入不放进 store：调用 API（如同步用户属性）、切换后端 scope、合并多企业源项目列表等逻辑留在 hook（`useModel`、`useProject` 的各平台变体），由 hook 调用 store 的 setter。这样 chat-core 不需要 import API 客户端与 backend-scope。
- 调用方可能传函数式更新（`setTasks(prev => ...)`），对应字段用 `Setter<T>` 类型并经 `resolveSetter` 处理。

## 3. selector 与订阅纪律

1. selector 必须是纯函数，**只读所属 store**，不在 selector 内 `useOtherStore.getState()` 或级联订阅其他 store。
2. 跨 store 的派生（如「当前会话的 run 状态」需要 `activeSessionId` + run 状态）写成 chat-core 内的**组合 hook**（例：`useActiveRunStatus`），在 hook 内分别调用两个 store 的 selector。
3. selector 返回新对象/新数组时，组件侧必须配 `useShallow`，避免引用误变导致重渲染：

   ```ts
   const snapshot = useSessionStore(useShallow(selectSessionSnapshot));
   ```

4. 跨 store 的**写操作**只允许出现在 action / 编排层中，通过 `useOtherStore.getState().action()` 调用，禁止在 React render 期间写。
5. 组件优先用精确 selector 订阅字段；迁移期未改造的约 220 个消费者继续走 `store/chat-adapter.ts` 的 `useChatState()` 聚合入口，签名与返回形状保持不变。

## 4. run/session 关键约定

- `activeSessionId` 是 session-store 的一等字段，禁止再用 ref 镜像当前会话 id。
- run-store 按 `sessionId` 存 per-session 状态（吸收现有 `store/agent-run-state.ts` 的 Map 模式）；导出的 `updateAgentRunState` / `getAgentRunState` / `isSessionRunning` / `removeAgentRunState` / `subscribeAgentRunStates` / `useAgentRunStates` 在阶段 2 迁移期间**签名与引用语义保持不变**。
- `status` / `typing` 是 per-session 状态的派生视图，不允许再维护第二份全局真相源；当前会话投影由组合 hook 提供。

## 5. 测试

- 测试框架为 vitest，用例与源码同目录放 `__tests__/*.test.ts`（或 `*.test.ts` 就近放置）。
- store 纯逻辑直接用 `useXxxStore.getState()` / `setState()` 测试，无需 React 渲染；组件/hook 测试后续阶段再引入 jsdom + Testing Library。
- 每个 `resetXxxStore` 必须可用于测试间隔离；`beforeEach` 中调用相关 reset。
- 运行：`npm test`（单次）或 `npm run test:watch`。
- 测试文件与 `vitest.config.ts` 已在主 `tsconfig.json` 的 `exclude` 中（测试类型检查由 vitest/esbuild 负责，避免旧版 TS 4.9 与新版依赖类型冲突）。

## 6. 迁移期兼容

- `store/chat-adapter.ts` 是长期保留的聚合层：`useChatState()` 内部从各 store 取切片并用 `useMemo` 拼回旧形状；未迁移消费者零改动。
- 插件侧逃生舱：编排层继续把聚合快照赋给 `plugin.context`，时序与现状一致（effect/render 赋值点保持不变）；插件命令式路径长期改走 `chatActions` / `getState()`。
- 状态所有权按阶段一次性移交：adapter 只读不写，写路径全部走 store action，避免新旧双写。
