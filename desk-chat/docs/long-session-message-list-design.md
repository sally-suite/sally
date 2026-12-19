# 长会话消息列表优化设计方案

> 范围：chat-list 消息列表（desk / enterprise / web 构建共用）
> 分支：`feat/chat-window-and-memory-compaction`（§1、§2 已实现并提交 `bbf06f738`）
> 状态：§1 已实现 ✅ ｜ §2 已实现 ✅ ｜ §3 方案评审中 ⏳

## 0. 背景与问题分析

对消息列表长期会话的性能风险排查结论：

| 层 | 现状 | 风险 |
|---|---|---|
| LLM 上下文 | 前端历史组装已有 `slice(-20)` 滑动窗口（[server-agent-loop-ui.tsx](../../packages/chat-list/plugins/sally-chat/server-agent-loop-ui.tsx)），服务端 tool 结果有 `compactToolResults` 分层截断 | token 超限风险已被兜住 |
| 上下文质量 | server loop 路径超过窗口的早期轮次**静默丢弃**（无摘要），长会话后模型失忆 | 回答质量风险 |
| 前端渲染 | `MessageList` 全量 mount（无虚拟化），store 全量保存 | **主要性能风险**：300+ 消息时切换会话卡顿、滚动掉帧 |
| 已有局部优化 | 工具调用按轮次折叠（`AgentProcessBlock`，折叠态内部组件不挂载，每轮仅一行头部）；OnlyOffice 文档房间有历史分页（首屏 80 条 + 50/页） | 文档房间已缓解；普通会话无任何缓解 |

因此确定三个方向：① 普通会话窗口化渲染（虚拟滚动）；② server loop 补齐 memory 压缩；③ 用户消息导航条提升长会话可用性。

---

## 1. 消息列表窗口化渲染（虚拟滚动）— 已实现 ✅

### 1.1 设计

不引入第三方虚拟列表库（react-window 等），采用**尾部窗口 + 渐进展开**方案：与 chat 场景吸底滚动的既有逻辑完全兼容，改动集中在 `message-list` 一个组件。

| 常量 | 值 | 说明 |
|---|---|---|
| `RENDER_WINDOW` | 60 | 默认只挂载尾部 60 个渲染项（分组后）的完整 DOM |
| `RENDER_WINDOW_STEP` | 60 | 每次展开增加 60 项 |

### 1.2 行为规格

1. **尾部窗口**：`windowCount === null` 表示尾窗模式，`visibleItems = renderItems.slice(-60)`；更早项折叠为顶部一个「查看更早的消息（N）」按钮（i18n key：`chat.earlier_messages`，en/zh 已加）
2. **渐进展开**：点击按钮**或滚动到顶部**（scrollTop < 72）自动展开下一批 60 项；展开时记录 `{ scrollTop, scrollHeight }` anchor，在 `useLayoutEffect([windowCount])` 中做 `scrollTop += 新旧 scrollHeight 差值` 补偿，视口不跳动（复用文档房间历史前插同款方案）
3. **会话切换/收缩重置**：首项 key 变化或消息数收缩时收回窗口（`windowCount = null`），避免上一会话的长列表泄漏挂载
4. **吸底逻辑不受影响**：`followBottomRef`、`showBackBottom`、`lastMessageScrollKey` 自动滚动均基于完整 `messages` 计算，窗口化只影响 mount 范围
5. **opt-out**：`virtualize={false}` 时行为与原版完全一致

### 1.3 接入点

| 调用方 | 配置 |
|---|---|
| `chat-list/index.tsx`、`chat-render-core.tsx`（普通会话） | 默认开启窗口化 |
| `message-list/index.enter.tsx`（OnlyOffice 文档房间） | `virtualize={false}`：该路径已有 document-thread 分页 + 前插滚动锚点，叠加会互相干扰 |

### 1.4 与折叠工具块的关系

工具调用轮次折叠态（`AgentProcessBlock` 默认 `open=false`）内部 `ToolMessage`/`Thinking` 组件**不挂载**，每轮仅一行头部 DOM——窗口化 + 折叠双保险下，长会话 DOM 节点数恒定在窗口规模。已展开的 block 保持挂载（组件内部 state），属用户主动行为，量级可控。

---

## 2. 服务端循环 memory 压缩 — 已实现 ✅

### 2.1 问题

server agent-loop 路径（desk/enterprise 主路径）每轮结束向 session memory 追加 user + assistant 各一条，memory 无上限增长；组装历史时仅 `slice(-20)`，**早期上下文静默丢弃**。前端循环路径（plugin.tsx `onReceive`）已有 `summaryHistory` 压缩机制（>30 条时 LLM 摘要），两条路径行为不一致。

### 2.2 设计

- **触发**：发送前（非 attach 模式）检查 `this.memory.length > 40`（`AGENT_LOOP_MEMORY_COMPACT_THRESHOLD = 40`）
- **压缩**：调用既有 `this.summaryHistory(this.memory, 40)`——旧轮次经 LLM 生成 `[History]` 摘要（user 角色消息置于最前），保留最近 ~6 条原文；摘要同时提示模型沉淀用户偏好（update_user_profile）与可复用流程（save_as_skill）
- **结果回写**：`this.memory = 压缩结果`，随 session-store 持久化；后续 `slice(-20)` 自然包含摘要 + 近期原文
- **失败降级**：压缩是 best-effort，LLM 调用失败仅 `console.warn`，按原滑动窗口继续发送，不阻塞用户输入
- **对称双写**：按 `server-agent-loop-ui.tsx` 文件头的对称约束，[server-agent-loop-ui.tsx](../../packages/chat-list/plugins/sally-chat/server-agent-loop-ui.tsx)（desk/enter/mobile）与 [plugins/sally-chat/index.tsx](../../packages/chat-list/plugins/sally-chat/index.tsx)（CDN/Web）两侧同步实现，阈值常量与逻辑一致

### 2.3 已知取舍

- 压缩后近窗原文从 20 条缩至 ~6 条（summaryHistory 的 `recentCount=6`），由摘要补偿信息量——与前端循环既有行为保持一致，如需调大可后续参数化
- 压缩调用发生在发送链路上，跨过阈值的那一次发送会多一次 LLM 往返（与前端循环现状一致）

---

## 3. 用户消息导航条（User Message Navigator）— 方案评审中 ⏳

### 3.1 交互规格

- **位置**：消息滚动容器右缘垂直居中，`absolute right-1.5`，仅矩形本体可点击，不干扰消息选择
- **矩形（bar）**：默认宽 10px × 高 20px `rounded-full`；数量 = 当前会话用户消息数，容器 `max-h-[60vh]` 内 `justify-between` 均匀分布（>30 条自动变密，无需滚动导航条）
- **hover 波浪动画**（macOS Dock 式）：

  ```
  width(i) = 10 + 26 × exp(-(d / 1.5)²)     d = |i - hoveredIndex|
  ```

  悬停项 36px 最长、相邻项按距离衰减（36 → 21 → 13 → 10）；每 bar `transition: width 180ms ease-out`，纯 CSS 插值，无逐帧 JS。交互演示已在评审时提供（HTML widget）。
- **hover 提示**：bar 右侧浮出 tooltip「#12 · 消息摘要前 40 字」，CSS `group-hover` 实现
- **点击导航**：平滑滚动到目标消息 + `nav-flash` 高亮渐隐 1.2s（纯 DOM class 操作，不触发 React 重渲染）；程序滚动期间设 `programmaticScrollUntilRef` 防止与吸底逻辑打架
- **响应式**：`hidden md:flex`，移动端隐藏（hover 交互不适用，宽度自适应不写死像素）

### 3.2 与窗口化渲染的协同（关键点）

导航展示**全部**用户消息（数据层派生，不受窗口限制），但目标可能位于未挂载窗口内，直接 `querySelector` 会找不到节点。导航流程：

```
点击 bar
  → entry.index >= hiddenStart？（目标已挂载）
      ├─ 是：直接 scrollTo + flash
      └─ 否：expandToCover(entry.index)
            → setWindowCount 覆盖目标索引（+10 条余量）
            → useLayoutEffect([windowCount]) 中检测 pendingNavRef
            → 窗口覆盖后执行滚动 + flash（复用现有 anchor 补偿）
```

### 3.3 前置改动

基础版 `message/message-inner.tsx` 根节点补 `data-message-id={message._id}`——enter 变体的 IntersectionObserver 已依赖该约定（`message/index.enter.tsx`），统一后两端一致。

### 3.4 实现结构

```
components/message-list/
├── index.tsx            # 挂载导航；新增 expandToCover / pendingNavRef / navigateToEntry
└── user-message-nav.tsx # 新组件：bar 列 + falloff 宽度 + tooltip（React.memo）
```

数据源：`renderItems` 过滤 `role === 'user'` 派生 `{ id, index, excerpt }`；不需要新依赖、不动 store / 服务端。

### 3.5 边界与降级

| 场景 | 处理 |
|---|---|
| 用户消息 ≤ 1 | 不渲染导航 |
| 移动端 / 窄屏 | `hidden md:flex` |
| 文档房间（enter 变体） | MVP 不启用（已有分页 + 未读标记），`showNav={false}` |
| 会话切换 / 消息删除 | entries 随 renderItems 派生自动跟随 |
| streaming 中点击 | 允许，flash 目标为用户消息节点 |

### 3.6 测试计划

- 单测：falloff 宽度函数（d=0 → MAX、对称性、d→∞ → BASE）；`expandToCover` 覆盖计算
- 手工：hover 波浪平滑无卡顿；点击窗口内/外消息均可达且落点正确；吸底状态不被程序滚动破坏；切换会话导航刷新；窄屏不渲染

---

## 4. 总体验证

已完成（§1/§2）：

- `tsc --noEmit`：改动文件零错误（仅剩历史遗留 `@types/d3-dispatch` 报错）
- `vitest run`：81 个测试全部通过
- 建议手工：跑 20+ 轮长对话，确认①列表仅渲染尾部、顶部折叠按钮展开不跳屏；②跨过 40 条阈值的发送触发压缩且回答仍能引用早期内容

## 5. 分期总览

| 期 | 内容 | 状态 |
|---|---|---|
| P0 | 窗口化渲染 + memory 压缩 | ✅ 已实现（分支 `feat/chat-window-and-memory-compaction`） |
| P0 | 用户消息导航条（bar 列 + 波浪动画 + 点击导航含窗口展开） | ⏳ 待实现 |
| P1 | 导航当前位置指示（滚动时高亮最近用户消息 bar） | 未开始 |
| P2 | 文档房间启用导航；minimap 拖拽快速滚动；压缩阈值参数化 | 未开始 |
