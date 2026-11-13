# Agent 会话后端落库方案（后台执行 + 续播）

> 状态：设计稿 · 2026-11
> 范围：desk-chat/server、enterprise-chat/server（接口一致，同步落地）、packages/chat-list 前端

## 1. 背景与问题

当前 agent-loop 会话的消息持久化由**前端触发**：`chatContext` 在 `status: !done → done` 转换时调用 `saveChatHistory()` 写入（server 构建走 `session-sync-core` 增量协议，纯前端构建走 IndexedDB）。由此带来两个问题：

1. **执行中切换/新建会话被迫终止**：`newChat()` 第一步 `stopChat()` → `cancelServerAgentLoop()`，服务器 run 被 abort，未完成任务的产出丢失。
2. **保存依赖会话在前台**：如果允许后台跑完，前端已切走，`saveChatHistory` 依赖的 React state（messages/memory/tree/imageStore）已不属于旧会话，无法正确落库。若强行做前端后台保存，需要整套隔离机制（私有快照、事件流接管、双写竞争处理），复杂且易错。

### 关键代码事实

| 事实 | 位置 |
|---|---|
| agent 循环在服务端执行，SSE 断开 ≠ 循环终止 | `server/src/routes/agent-loop.ts`（`request.raw.on('close', unsubscribe)` 仅取消订阅）、`server/src/services/agent-loop/manager.ts`（RunEntry.buffer 保留全部事件，`subscribe()` 支持补发） |
| agent-loop 的 sessionId 就是 conversationId | `plugins/sally-chat/index.tsx` `getServerSessionId()` |
| 服务器已有 `sessions` 表，schema 与前端 Session 一致 | `server/src/models/sessions.ts`（messages/memory/images/tasks/tree 均为 JSON 列） |
| 增量落库协议已存在（前端驱动） | `packages/chat-list/service/session-sync-core.ts`，desk/enter 共用 |
| 服务端 granular 路由已实现 | `server/src/routes/history.ts`：`save_session / sync_session / upsert_messages / delete_message / upsert_memory / save_tree` |
| 事件→消息映射目前在前端插件里 | `plugins/sally-chat/index.tsx`（AgentEvent → `buildChatMessage` 形状） |
| trace 回放基础设施存在但默认关闭 | `services/agent-loop/trace.ts`（`AGENT_LOOP_TRACE=on` 才写 JSONL） |

## 2. 目标

1. 执行中点"新会话"时给出确认：**终止并新建 / 后台运行 / 取消**。
2. 后台运行：服务器循环继续执行并**持续落库**，前端切走后无需维护任何状态。
3. 重新进入会话：从库中加载已完成内容，若 run 仍在跑则通过 SSE 续播实时过程。
4. 终止（abort）不丢内容：已产出的消息在取消点之前均已增量落库。
5. fork 分支（树快照）在后端持久化下不丢失。
6. legacy 纯前端 agent loop 不受影响，继续走 IndexedDB。

## 3. 总体设计

**单写者模型**：agent-loop 会话在 run 存活期间，服务器是唯一写者；前端只读 + 展示。复用现有 `session-sync-core` 协议与服务端 `sessions` 表，不新造存储。

```
┌──────────┐  /run(带树快照)   ┌─────────────────────────────┐
│ frontend │ ───────────────▶ │ server: agent-loop manager   │
│          │ ◀─────────────── │   loop.ts ──▶ session-persist │──▶ sessions 表
│  /events │   SSE 事件流      │                  (进程内复用) │    (history persist service)
│  /status │                  └─────────────────────────────┘
└──────────┘
```

## 4. 服务端改动（desk-chat/server 与 enterprise-chat/server 同步）

### 4.1 抽取 `services/history/persist.ts`

把 `routes/history.ts` 中 `save_session / sync_session / upsert_messages / delete_message / upsert_memory / save_tree` 的实现抽成进程内函数（签名与语义不变，幂等 upsert、按 `_id` diff），HTTP 路由改为薄封装。agent-loop 直接进程内调用，省去 HTTP 往返。

### 4.2 新增 `services/agent-loop/session-persist.ts`

**事件→消息映射移植**：将 sally-chat 插件中的映射逻辑移植到服务端，产出与前端 `buildChatMessage` 形状一致的 `IChatMessage` JSON（`message.complete` / `tool.call` / `tool.result` / `ui.card` 级别；`*.delta` 不落库）。

**消息 id 规则**：服务端生成稳定 id（建议 `${runId 短码}-${turn}-${step}`），随事件下发；前端流式渲染直接使用该 id。保证"库里读到的"与"SSE 补发的"能按 id 对齐去重。

**落库节奏**（对齐 session-sync-core 协议）：

| 时机 | 动作 |
|---|---|
| `run.start` | `save_session` 元数据 bootstrap（messages/memory 置空，写 agent/model/input/email） |
| 每个消息完成态 | `upsert_messages`（幂等） |
| turn 结束 | `upsert_memory`（loop 自身的对话历史）+ 树有变化时 `save_tree` |
| `loop.done` / `error` / **abort** | 最终 `upsert_memory` + 兜底一致性校验 |

**树快照**：`/run` 请求体扩展两个字段：`treeSnapshot`（前端 `serializeTree(tree)` 的结果）与 `treeTurnId`（本轮 user turn 的节点 id）。服务端把本轮产生的消息/turn 追加到这棵树上再 `save_tree`，fork 分支得以保留。

**失败处理**：落库失败不阻断循环（warn + 下个里程碑重试）；进程内写库，无网络故障面。

### 4.3 新增端点

| 端点 | 说明 |
|---|---|
| `GET /api/agent-loop/status?sessionId=` | `{ running, runId }`；进会话前探测、会话列表角标 |
| `GET /api/agent-loop/events?sessionId=` | SSE；内部直接 `manager.subscribe(sessionId, ...)`，自动先补发 buffer 再实时推送；带 `verifySessionAccess` 校验 |

（可选）`POST /api/agent-loop/detach`：如需要"后台运行"语义更明确，可在切走时通知服务器该会话已无人订阅；一期可不加——订阅本来就与循环生命周期解耦。

## 5. 前端改动（packages/chat-list）

### 5.1 单写者收敛

- chatContext 的 `saveChatHistory` 增加守卫：当前会话为 server 构建（`session.desk.ts`/`session.enter.ts` 生效）**且**存在活跃/近期 server run 时跳过（服务器是唯一写者）。
- legacy 纯前端构建（`session.ts` IndexedDB）路径完全不动。

### 5.2 newChat / switchPlugin 确认弹窗

`status !== 'done'` 时弹三选一：

- **终止并新建**：走现有 `stopChat()`（cancel 服务器 run），因增量落库，取消点前内容不丢；
- **后台运行**：**不 cancel**，直接清列表、换 conversationId。服务器循环继续跑、继续落库；
- **取消**：留在当前会话。

实现上只需给 `newChat()` 增加一个 `mode: 'cancel' | 'background'` 参数与确认 UI（`components/view-toggle` 或 composer 附近已有确认框组件可复用）。

### 5.3 会话加载与续播

1. 打开会话：`get_session`（现有 session service，API 零改动）→ `restoreTree` + `resetList`。
2. `GET /api/agent-loop/status` 探测：
   - `running` → 连 `/events` SSE；buffer 补发部分按消息 id 去重合并进列表，之后实时渲染（事件处理走 sally-chat 现有管线，仅需跳过重复的 `run` 声明）；
   - 不在跑 → 检查库里是否有比本地新的消息（简单方案：直接以库为准覆盖加载）。
3. 后台完成的会话：会话列表可用 `status` 批量探测（一期可先不做角标，进入时自然加载到最新内容）。

### 5.4 前端工具（frontend.tool.request）约束

后台 run 请求前端工具时无人应答会 pending。一期处理：服务器对该请求设超时（如 60s），超时自动回 `"user is away"` 让 loop 继续或收尾；用户回到会话时若仍在 pending 则弹出补答卡片。**这是本方案唯一的体验缺口**，依赖前端工具的任务不适合纯后台跑完。

## 6. 不做 / 边界

- `AGENT_LOOP_TRACE` 保持默认关闭（落库已覆盖恢复需要；trace 仅调试用）。
- 多标签页同时打开同一会话：服务器单写者保证一致性；两个标签都收 SSE 只是重复渲染，无数据风险。
- 企业端 `session.enter.ts` 的 `upsertMessages` 等辅助导出不变。
- 纯前端 agent loop（无 server 环境）能力不变。

## 7. 实施步骤

| 阶段 | 内容 | 端 |
|---|---|---|
| P1 | 抽取 `services/history/persist.ts`；`routes/history.ts` 改薄封装 | 两个 server |
| P2 | `session-persist.ts`（映射移植 + 落库节奏）+ `/run` 请求体扩展（树快照） | 两个 server |
| P3 | `/status`、`/events` 端点 | 两个 server |
| P4 | 前端单写者守卫 + newChat 确认弹窗（终止/后台/取消） | chat-list |
| P5 | 进会话加载 + SSE 续播 + 消息 id 对齐合并 | chat-list |
| P6 | 前端工具超时兜底 | server（pending.ts） |

## 8. 验收要点

1. 执行中点新会话 → 选"后台运行" → 列表显示会话仍在跑 → 服务器落库持续增长 → 回到会话看到完整过程 → 跑完后消息/记忆完整。
2. 执行中点新会话 → 选"终止并新建" → 取消点前的消息已入库，重新进入不丢。
3. fork 出的分支在后台任务完成后仍存在于树形视图。
4. 会话中途刷新页面/断网重连 → `/events` 补发不重不漏（id 对齐）。
5. legacy 纯前端构建回归：IndexedDB 保存路径不受影响。
6. desk 与 enterprise 两端接口行为一致（同一套 P1–P3 代码路径）。
