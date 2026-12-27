# Agent Loop Sub-Agent（delegate）设计 —— 分布式同级 run 版

> 状态：**v1 已实施**（分支 `feature/agent-loop-sub-agent-fork`，含 §5–§8 全部 v1 范围与 §6.6 主子会话树；v2 项——AsyncTask 回调、detached、`agent_definitions` 表——未实施；**子会话续聊已于 v2 落地**）。修订记录：v1 选定「父 run 进程内嵌套 fork-join」；v2（2026-12-25）按新需求改版——**水平扩展多实例、子 run 为与主 run 同级的独立 run、可运行在其他实例、主 Agent 经数据总线与子 run 沟通协调并负责其启动与退出**；v2.1（2026-12-26）**工具更名 fork → delegate**（Unix fork 语义是「复制自己」，与本工具「全新上下文委派」不符，对齐 OpenHands DelegateTool 参照；代码标识符/env/文档同步统一，分支名与 `#sub-` 会话 id 约定保留），子会话续聊落地。前置阅读：`docs/agent-loop-multi-instance.md`、`services/agent-loop/loop.ts`、`manager.ts`、`run-bus.ts`。

## 1. 背景与目标

现状：server 端 agent 循环是「以 run 为单位的无状态设计」，状态分布在 JSONL trace（按 `sessionId/runId.jsonl` 分文件）、DB（dynamic-state / chat 消息 / usage / error_logs）与进程内存（manager 的 runs Map、事件 buffer、pending 审批 round-trip），多实例由 Redis runBus 镜像/路由。

目标（v2 需求）：

1. **水平扩展**：delegate 出的子 run 可被调度到任意实例执行，负载可在实例间摊开；
2. **同级 run**：子 run 是一次正式 run（走 `manager.startRun` 同一代码路径），不是父 run 进程内的嵌套循环；
3. **总线协调**：主 Agent 与子 run 通过 runBus 既有原语通信（事件、结果、取消、审批转发）；
4. **主 Agent 负责子 run 的启动与退出**：delegate 启动、join 收取结果、退出时级联取消、孤儿兜底回收；
5. **主子会话树**：子 session 挂在主 session 下，用户在会话列表点开即可查看子 session 的完整会话记录（子 agent 的对话、工具卡全过程）。

非目标（v1）：detached 后台子 run（delegate 即返回、子 run 跨父 run 存活）——v2 阶段；用户手动与子 run 对话；子 run 的孙代递归（depth = 1）。

## 2. 已核实的现状事实（设计前提）

1. **每 session 单活跃 run**：`manager.ts` 的 `runs: Map<sessionId, RunEntry>`，新 run abort 旧 run。它是 `peekLastTurn`（trace mtime 序 → turn 单调）、sessionOwners、runBus 注册路由的地基。
2. **事件扇出链**：`startRun` 的 emit 闭包把事件推进 内存 buffer → SessionPersister → Redis runBus → SSE subscribers；seq 由 `AgentLoop.emit` per-run 分配，SSE 重连按 `seq > fromSeq` 补拉。
3. **runBus 跨实例原语已齐备**（本次设计不新增总线协议，只加一个 job 通道）：`publishEvent`（事件镜像 + buffer 重放）、`registerRun/settleRun/lookupRun`（run 注册表）、`requestCancel`（取消路由到 owner 实例）、`requestRespond`（审批/前端结果路由到 owner 实例）；routes 层已实现「run 不在本实例 → lookupRun → requestRespond/requestCancel 转发」。
4. **pending round-trip** 以 `(sessionId, runId, callId)` 为 key，天然支持任意 run。
5. **沙箱**：`runInAgentContext`（AsyncLocalStorage）携带 projectRoot 路径沙箱；整个 run 在其中执行。
6. **消息上下文在客户端**：`body.messages` 由客户端组装传入；子 run 的上下文将由服务端构造（见 §5.3）。
7. **工具调度顺序执行**：批量并行子 run 必须用「一次 delegate 调用带 tasks 数组」实现，不改调度器。

## 3. 开源调研摘要

| 方案 | 形态 | 关键借鉴 |
|---|---|---|
| Claude Code（Task tool） | 独立 system prompt + 工具白名单 + model；全新上下文；只有最终消息回传 | 委派 prompt 四要素（objective/输出格式/工具指引/边界）；maxTurns → partial |
| OpenAI Agents SDK（asTool） | 嵌套 run，tool result 回传 | trace 用 span 树（parent_id）——对应我们的 parentRunId 字段 |
| LangGraph（Send/subgraph） | map-reduce fan-out；checkpoint 按 thread_id | interrupt 沿调用栈传播 → 对应取消级联；per-invocation 持久化贴合无状态 run |
| OpenHands（DelegateTool） | spawn(ids) + delegate(tasks)，阻塞合并、逐子代理报错 | **与本设计最贴近**：具名子代理、同 workspace、独立会话 |
| smolagents（managed_agents） | 子 agent 与工具同等级，name + description | description 决定委派时机 |

Anthropic《multi-agent research system》工程要点（全部采纳）：并行 3–5 个 subagent；大产物写文件只回传引用；token ~15× 需要 effort 缩放与硬预算；异步化的结果协调/状态一致性/错误传播是三大难点——所以 v1 保持同步 join，同级 run 只解决「在哪执行」，不改变 join 语义。

## 4. 核心决策

### 4.1 子 run = 正式 run + synthetic sessionId 命名空间

子 run 走 `manager.startRun`，与主 run 完全同级。为了让它复用（而不是打破）「每 session 单活跃 run」等全部不变量，子 run 使用**合成的子 sessionId**：

```
childSessionId = `${parentSessionId}#sub-${childRunId.slice(0, 8)}`
```

- 一次 delegate 的 N 个 task = N 个独立子 session，每个子 session 内恰好一个 run——现有 manager/runBus/pending/trace 语义原样成立，主/子在每一层天然隔离；
- `#` 在 trace 路径 sanitize 中被替换为 `_`，不影响存储；Redis key 合法；
- **否决的替代**：manager 键改造为 `(sessionId, runId)` 复合键——侵入面大（sessionOwners、isRunning、listRunningSessions、runBus 全部 key 语义都要动），且 `peekLastTurn` 的 mtime 依赖仍需另行处理；synthetic sessionId 让所有这些「零改动」。

代价与对策：会话列表/管理端会出现 `#sub-` 条目，需要按主子树归并展示（§6.6）——这个「代价」正好被主子会话树需求转化为产品能力：synthetic sessionId 天然就是用户可点开查看的子会话身份。

### 4.2 放置调度：local-first + Redis work queue

- 默认 local-first：父实例有空闲 delegate 槽位（`AGENT_LOOP_DELEGATE_SLOTS`，默认 4）则本地执行，否则任务入 Redis Stream `agentloop:delegate:queue`，各实例以 consumer group 抢占执行（含父实例自己）；
- 数据面约束：子 run 的 file/shell 工具作用于 projectRoot。**多实例水平扩展要求 projectRoot 位于共享卷**（所有实例同一路径可见），否则调度必须 sticky 到持有该项目的实例（`AGENT_LOOP_DELEGATE_PLACEMENT=sticky`，按 runBus run 注册表查父 run 所在实例并在其上排队）。部署前提写入 §8；
- 消费者取到 job 后 `startRun`（子 synthetic sessionId），注册进 runBus——此后 cancel/respond/事件路由全部走既有机制。

### 4.3 协调协议：复用 runBus 原语，仅新增 job 通道

| 方向 | 通道 | 说明 |
|---|---|---|
| 父 → 调度 | `agentloop:delegate:queue`（新增，唯一新通道） | DelegateJob：childSessionId、父归属、agent 定义、task、预算 |
| 父 → 子 | `ch:cancel:<childSessionId>`（既有） | 取消级联 |
| 子 → 父（流） | `ch:events:<childSessionId>` + events buffer（既有） | 父订阅子事件流（进度、审批卡、loop.done） |
| 子 → 父（结果） | 子事件流中的 `loop.done`（既有） | 最终 assistant 消息 + reason，无需新协议 |
| 客户端 → 子 | `ch:respond:<childSessionId>`（既有） | 审批应答跨实例转发 |

### 4.4 失败不自动重试

Agent run 非幂等（可能已写文件/发消息）。实例崩溃 → job lease 过期后由其他实例通过 `XAUTOCLAIM` 认领，认领者先 `lookupRun(childSessionId)`：仍在跑则只接管订阅，已死则标记 `failed` 回传父——**绝不重跑**。

## 5. delegate 工具协议

### 5.1 工具 schema（对模型暴露）

```jsonc
{
  "name": "delegate",
  "description": "Spawn one or more sub-agent runs to work on delegated tasks. Each sub-agent runs with an independent context (possibly on another server instance) and returns only a final summary. Use for parallel research, bulk exploration, or isolated subtasks. Sub-agents share the project directory: have them write large outputs to files and return only file references plus a short summary.",
  "parameters": {
    "type": "object",
    "properties": {
      "tasks": {
        "type": "array", "maxItems": 5,
        "items": {
          "type": "object",
          "properties": {
            "agent":   { "type": "string", "description": "Sub-agent type name" },
            "task":    { "type": "string", "description": "Objective, expected output format, tool guidance, task boundary" },
            "context": { "type": "string", "description": "Optional parent-side context excerpt" }
          },
          "required": ["agent", "task"]
        }
      }
    },
    "required": ["tasks"]
  }
}
```

批量数组 + `Promise.allSettled` fan-out（Anthropic 模式），顺序调度器零改动。回传：逐项 `{ task, status: completed|partial|error|cancelled, summary, artifactFiles? }`。

### 5.2 子代理定义（v1 内置预设）

| name | tools | model | 用途 |
|---|---|---|---|
| `explore` | 只读集（file_read / file_map / 只读 shell 门 / mcp 读） | 继承父或 `body.childModel` | 搜索、阅读、汇总 |
| `worker` | 全量 server 工具，不含 delegate | 继承父 | 可写文件、跑命令 |

v2 做 DB 表 `agent_definitions`（name/description/tools/model/system_prompt），管理端 CRUD，进 registry instruction。

### 5.3 子 run body 构造

```ts
{
  sessionId: childSessionId,          // synthetic，见 §4.1
  messages: [{ role: 'user', content: buildChildTaskPrompt(task, context, agent, parentConversation) }],
  instruction: agentDef.systemPrompt, // 全新上下文：不继承父 assistant/tool 消息 / 父 system prompt
  tools: agentDef.tools,
  model: agentDef.model ?? body.model,
  provider: body.provider,
  projectRoot: body.projectRoot,      // 沙箱与 AGENTS.md 注入一致
  userEmail: body.userEmail,
  permissionMode: body.permissionMode,
  maxSteps: agentDef.maxSteps ?? DEFAULT_CHILD_MAX_STEPS,
  frontendTools: [],                  // v1 子 run 无前端工具
  runKind: 'sub',                     // 新增：manager/persister 按此分流
  parentSessionId, parentRunId, depth,
}
```

**父上下文注入（parentConversation）**：子代理对父会话的感知原先完全依赖主模型自愿写 `task`/`context`，用户亲口的约束（方案选择、排除项、风格要求）在模型漏写时丢失。修正：父 loop 构造 delegate ctx 时由服务端自动收集主会话**最近的用户消息**（`buildParentConversation`，仅 role=user，取最近 5 条、每条截断 1500 字符、整块上限 6000 字符），注入子 prompt 的 `## Parent conversation (recent user messages)` 段。确定性强、零额外模型调用；远端放置路径经 `DelegateJob.parentConversation` 随队列整包 JSON 透传，跨实例不丢失。仍是「关键约束不丢」而非完整上下文继承——父模型的中间推理（读过什么、试过什么）仍需主模型写进 `context`。

**共享提示词模块（prompt-modules.ts）**：子 run 与主 run 走同一条 `buildSystemPrompt` 管线，服务端对**每个 run**（主+子）追加 `SAFETY_SECTION`（安全防御 6 节）与 `OUTPUT_FORMAT_SECTION`（LaTeX / Mermaid / ECharts / SVG 输出约定）——子会话树 UI 独立渲染子气泡、summary 桥接回父流，子代理必须遵守与主 agent 相同的输出格式。这两段原在客户端 `instruction.{enter,desk}.md` 中各存一份（已删除），`prompt-modules.ts` 是唯一维护点；角色级指令仍按构建变体留在客户端 md。部署顺序：先发服务端，再发使用删段后 md 的客户端包（旧客户端只是临时重复注入，反序则会丢段）。

## 6. 详细设计

### 6.1 事件桥接与 seq 重编

子事件是独立 seq 空间，直接进父流会破坏 SSE `fromSeq` 补拉。桥接层：

- 父端 delegate tool 为每个子 run 建立 **ChildEventSource**：本地放置 → `manager.subscribe(childSessionId)`（含 buffer 回放）；远端放置 → 订阅 `ch:events:<childSessionId>` + 回放 Redis events buffer；
- 源事件经 **ChildEventBridge** 改写后交给父 loop 的 `adoptExternalEvent`（新增受保护方法：stamp 父流 seq + 推 subscriber，**不写父 trace**——子事件已由子实例写自己的 trace 文件，避免双写）：
  ```ts
  { ...event, seq: parent.nextSeq(), sessionId: parentSessionId,
    runId: childRunId, childSessionId, parentRunId, depth }
  ```
- 客户端零协议改动：子事件随父 SSE 到达，msgId 前缀含 childRunId 天然不冲突，UI 按 `childSessionId` 折叠进 delegate 工具卡（v1 可只消费 tool.call/result + loop.done）；
- 父事件 buffer/runBus 镜像自动包含桥接后的子事件 → 客户端断线重连、多实例重放全部无感。

### 6.2 持久化与归因

- **子 run 复用 SessionPersister 写一份真实会话**（v2 修订：主子会话树需求，见 §6.6）：`runKind: 'sub'` 时 manager 照常挂 SessionPersister，只是 options 传入 `childSessionId` 与 `parentSessionId`——子 run 的对话（assistant 气泡、工具卡、审批卡）持久化为 `Session` 表中一行**独立的子会话记录**，挂在父会话下。父会话消息列表完全不受污染（sessionId 不同，物理隔离）；
- **Session 表挂钩**：新增可空列 `parentSessionId`（索引）。SessionPersister 写子会话行时带上；主子树查询/归并以此为据（不依赖 `#sub-` 命名约定做查询，命名约定仅作兜底识别）；
- **agent_sub_runs 索引表**（可选，推荐）：childSessionId、parent_session_id、parent_run_id、agent、task、status（running/completed/partial/error/cancelled）、summary、started_at/ended_at、usage 汇总。供管理端审计、会话树的状态徽标（运行中/已完成/失败）与孤儿判定，避免树 UI 反复 lookupRun；
- **trace**：子 run 事件由子实例照常写 `<dataDir>/agent-traces/<childSessionId>/<runId>.jsonl`（`#`→`_` 自动 sanitize），与父 trace 分目录，零改动获得树形账本；`peekLastTurn` 只扫父 session 目录，不受子 run 干扰；
- **usage**：子 run `recordUsage` 的 `agent` 字段标 `sally-agent-loop:delegate` 并带 parentRunId，账单可按主 run 聚合。

### 6.3 生命周期：主 Agent 负责启动与退出

```
启动   delegate tool → placement 决策（local 槽位 / 入队）→ worker startRun(子 body)
       → 子实例 registerRun → 父订阅子事件流
join   delegate tool await 全部子 run 的 loop.done（本地=handle promise；远端=事件流）
       join 超时（AGENT_LOOP_DELEGATE_JOIN_TIMEOUT_MS，默认 15min）→ cancel + partial 回传
退出   父 run finally：对全部 live 子 run 逐个 requestCancel(childSessionId)（级联取消）
       —— 正常完成/abort/异常路径统一走这一步
孤儿   子 worker 每 30s lookupRun(parentSessionId)：
       父 run 注册消失（父实例崩溃）且本 run 非 detached → 子 run 自行 abort → status=cancelled
```

- 取消级联复用既有 `requestCancel` → owner 实例 `onCancel` → abort signal → 子 run 走正常 aborted 收尾（trace/persister/结算全部既有路径）；
- 主 run 的 abort signal 同时中断父端 join 等待（Promise 以 AbortError 结束，进入级联取消）；
- v1 强制 join（delegate 调用返回前所有子 run 已终结），不存在比父活得久的子 run——这是「主 Agent 负责退出」的强保证；detached 模式见 §9 v2。

### 6.4 审批与前端工具

- 子 run 审批卡：子实例 emit `approval.request`（key `(childSessionId, childRunId, callId)`）→ 事件流到父 → 桥接进父 SSE → 客户端渲染（标注「来自子代理 <name>」）→ 用户应答 POST `/respond`（sessionId=childSessionId）→ 路由层 lookupRun 不在本实例 → `requestRespond` 转发 owner 实例 → settle。**全链路既有机制，零新协议**；
- 子 run 继承父 `permissionMode`；`allow-always`（DB 白名单）与 `rememberRunApproval` 是 per-session 的——子 session 是新 key，**不继承父的会话级放行**（安全上宁可多问一次）；allow-always 白名单按 userEmail 全局生效，不受影响；
- v1 子 run `frontendTools = []`。

### 6.5 容量与成本闸

| 闸 | 默认 | env |
|---|---|---|
| 单次 delegate 并发子 run | 5 | 常量/工具 schema maxItems |
| depth | 1 | `AGENT_LOOP_DELEGATE_MAX_DEPTH` |
| 实例 delegate 槽位 | 4 | `AGENT_LOOP_DELEGATE_SLOTS` |
| 子 run step 预算 | 20 | `AGENT_LOOP_SUB_MAX_STEPS` |
| join 超时 | 15min | `AGENT_LOOP_DELEGATE_JOIN_TIMEOUT_MS` |
| 每用户全局并发 | 沿用现有 per-user 上限（子 run 计入，runBus 全局口径） | `AGENT_LOOP_MAX_CONCURRENT_RUNS_PER_USER` |

主 agent system prompt 增加 effort 缩放规则（简单任务不 delegate；调研类 2–3 个并行）。

### 6.6 主子会话树（用户可查看的子会话记录）

synthetic sessionId 在数据模型上天然是一个独立 `Session` 行，子 run 复用 SessionPersister 后，子 agent 的完整对话（气泡、工具卡、审批卡、memory turns）就存在于该行中。树能力只需三块增量：

**数据模型**：`Session` 表加可空索引列 `parentSessionId`（§6.2）。子会话行写入时带上；父会话删除时级联删除子会话行（Session/SessionMessage/SessionMemory 及 trace 目录）。

**列表 API**：会话列表接口对顶层列表过滤 `parentSessionId != null` 的行（子会话不再以平级条目出现），并按需提供子会话拉取：

- `GET /sessions?parentSessionId=` （或列表行内联 `children` 字段）：返回父会话的子会话列表（id、agent 名、task 摘要、status、startedAt）；
- 状态来源：运行中 → `agent_sub_runs.status` / `lookupRun`；终态 → `agent_sub_runs`（避免树 UI 拉全文）。

**前端交互**：

- 会话列表：父会话条目展开显示子会话列表（默认折叠，徽标显示数量与运行状态）；
- 点开子会话 → 进入只读会话视图（v1），按 sessionId 拉取消息渲染——完全复用现有会话消息加载/渲染组件，子会话记录与主会话同一套 UI；
- 运行中的子会话可实时观看：子会话视图复用现有 re-attach 订阅流（本实例 `manager.subscribe` / 跨实例 runBus events + buffer 回放），与主会话的断线重连逻辑同源；
- 主会话聊天区的 delegate 工具卡提供「查看子会话」入口（childSessionId），与树入口等价。

**只读边界（v1）与续聊方向（已确认的产品路线）**：v1 子会话视图不提供输入框——子 run 的输入只能来自主 agent 委派。**已确认后续开放子会话续聊**，且续聊不依赖 detached 模式：delegate 调用 join 完成后子会话即一个普通的已完成会话（独立 Session 行、owner、dynamic-state、消息历史齐备），用户发消息 → 按普通会话语义对 childSessionId 起新 run（`POST /run`，上下文由客户端照常组装）即可续聊。v1 无需为此做任何额外改造，只需在 v2 放开输入框并处理两个细节：续聊 run 的 usage 归因（仍挂 parentSessionId 便于聚合，但 agent 标记为普通会话）；续聊时父 run 已结束，不存在 join 冲突。detached 后台子 run（delegate 未完成前用户即可介入）是另一件独立的事，见 §9 v2。

### 6.7 长任务与回调机制（AsyncTask）

**v1 的答案（同步 join = park，不是空转）**：子 run 时间长时主会话确实要等，但等待的性质是 park——delegate tool 在 `executeCall` 内挂起一个 promise（复用 pending 的 park/settle 模式），此期间：不调模型（无 LLM 请求挂起，无 provider 超时风险）、不消耗父 run 的 step 预算、SSE 由 buffer/心跳维持，子 run 进度经桥接事件实时可见。等待上限 = `AGENT_LOOP_DELEGATE_JOIN_TIMEOUT_MS`，超时 → cancel 子 run + partial 回传。

**回调原语已存在**：`pending.ts` 的 park/settle（approval、frontend tool 就是「立即挂起、稍后由 `/respond` 回调 settle」的现成实现）+ runBus `requestRespond` 跨实例路由。AsyncTask 机制 = 把这套原语从「审批/前端工具」推广到一切长任务。

**AsyncTask 设计（v2）**：

1. **AsyncTaskRegistry**（per run）：`{ id, kind: 'delegate' | 'shell' | 'mcp', label, settle(complete|fail|cancel) }`；
2. **delegate 异步模式**：`delegate(tasks, mode: 'join'（默认）| 'nowait')`：
   - `nowait`：立即返回 task handles（tool result：`spawned: [id...]`），父模型当轮即可继续输出文本告知用户、或做其他工作；
   - **回调注入**：loop 结束条件从「模型无 tool call」放宽为「无 tool call **且** 无 pending async task」。模型无 tool call 但有 pending 任务时，run 不结束，emit `turn.wait`（客户端显示「等待后台任务」），park 等待回调；任务完成 → registry settle → 以 `role=user` 的系统事件消息注入（`[async callback] delegate id=X completed: <summary>`）→ 进入下一 step 由模型消化；全部收割后才发 `loop.done`；
   - 语义约束：run 生命延长到全部 nowait 任务终结——仍是「主 Agent 负责退出」，只是从「同步等待一个 tool call」放宽为「run 收尾前收割全部异步任务」；
3. **长工具调用同样适用**：bg 模式工具（`shell` 的 `run_in_background`、耗时 mcp 调用）execute 立即返回 job id，完成时走同一条回调注入路径；模型也可用 `task_status` 工具主动轮询（对齐 Claude Code `run_in_background` + `BashOutput` 模式）；
4. **API 约束**：OpenAI 协议要求 assistant tool_calls 必须紧跟对应 `role=tool` 消息，异步结果无法事后「补回原 tool result」——所以回调一律以后续 turn 的注入消息表达（delegate 原调用拿到占位 result，真实结果走 callback 消息）。这是 LangGraph/OpenHands/Claude Code 一致的形态；
5. **防护**：run 级 idle 上限（`AGENT_LOOP_RUN_MAX_IDLE_MS`，默认 30min，超过 → 取消全部 pending 任务并 wrap-up）；pending 任务数量上限；park 期间允许模型继续 delegate（depth/children 闸照常生效）。

**v3 detached（最终形态）**：run 可以真正结束，回调由 manager 以「向父会话注入消息起新 run」的方式唤醒——打破「一次输入 = 一个 run」，需客户端配合处理非用户输入触发的 run（v1/v2 的注入都发生在同一 run 内，无此问题）。

## 7. 事件类型扩展

`AgentEvent` 增加可选字段：`parentRunId?: string`、`depth?: number`、`childSessionId?: string`（仅桥接事件携带）。`run.start` payload 增加 `runKind?: 'main' | 'sub'`；新增事件 `turn.wait`（payload：pending async task 列表，v2 AsyncTask 机制使用）。

## 8. 部署与配置

- 跨实例调度要求 `REDIS_URL` 已配置（runBus enabled）；未配置时 delegate 全部本地执行（placement 恒为 local），行为退化为单实例多子 run——**同级 run 架构在单实例下同样成立**；
- 共享存储：placement=auto（可跨实例）时，projectRoot 必须是共享卷；否则 sticky；
- 新增 env：`AGENT_LOOP_DELEGATE_PLACEMENT=auto|local|sticky`、`AGENT_LOOP_DELEGATE_SLOTS`、`AGENT_LOOP_DELEGATE_MAX_DEPTH`、`AGENT_LOOP_SUB_MAX_STEPS`、`AGENT_LOOP_DELEGATE_JOIN_TIMEOUT_MS`、`AGENT_LOOP_RUN_MAX_IDLE_MS`（v2 AsyncTask）、`AGENT_LOOP_MAX_ASYNC_TASKS`（v2）。

## 9. 实施拆解

**v1（分布式同级子 run，同步 join）**

1. synthetic sessionId 规则 + `runKind: 'sub'` 贯穿 manager/persister/usage；
2. runBus 新增 delegate job Stream（入队 + consumer group + lease/claim + 不重试语义）；
3. delegate tool：tasks fan-out、ChildEventSource（local/remote 两态）、ChildEventBridge、join 与级联取消（父 run finally）；
4. `AgentLoop.adoptExternalEvent`（stamp seq + subscriber，不写 trace）；
5. 子会话持久化：SessionPersister 复用（childSessionId/parentSessionId options）+ `Session.parentSessionId` 列 + `agent_sub_runs` 索引表；
6. 子 run 孤儿回收（父 run 注册检查）；
7. 主子会话树：列表 API 过滤/子会话拉取 + 客户端树形会话列表 + 子会话只读视图（复用消息渲染与 re-attach 订阅）+ delegate 卡「查看子会话」入口；
8. 客户端（主会话侧）：delegate 卡片 + 子事件折叠渲染 + 审批卡子代理标注；
9. 内置 explore/worker 定义 + effort 规则进 prompt。

**v2**：子会话续聊开放（输入框 + 续聊 run 归因，见 §6.6）；**AsyncTask 机制**（registry + `delegate` nowait 模式 + bg 工具 + 回调注入 + `turn.wait`，见 §6.7）；detached 后台子 run（delegate 即返 task handle、`delegate_status`/`delegate_collect` 工具、子 run 跨父存活、子 run 独立重连）；DB `agent_definitions` 声明式子代理；子 run 明细折叠 UI 强化。

**v3**：跨项目/跨机调度（projectRoot 非共享时的 content-addressed 同步）、子 run 结果增量订阅（不等 loop.done 的流式 join）。

## 10. 风险与开放问题

1. **共享卷假设**：placement=auto 依赖所有实例看到同一 projectRoot；若实际部署是各自本地盘，必须 sticky，水平扩展收益打折——需与部署形态确认；
2. 子 run 审批卡在父会话 UI 中的归属展示（父卡片下嵌套 vs 平铺标注）需 UI 定稿；
3. delegate 风暴：模型连续多轮 delegate 的总量控制（除单次 maxItems 外，是否加「单 run 累计子 run 数」上限）；
4. `agent_sub_runs` 与 usage 的账单聚合口径（按主 run 汇总）需与计费侧对齐；
5. 子 run 是否允许 siege 安装工具（dynamic-state 是 per-session，子 session 独立，污染风险已隔离，但共享 SKILLS_DIR 写入仍互相可见）——v1 倾向子代理白名单禁 siege；
6. 主子会话树的删除语义（父删子级联）、子会话是否参与搜索/项目文件索引、以及 v2 detached 模式下子会话转正为可续聊会话的交互，需在树 UI 定稿时一并确认；
7. AsyncTask park 期间的连接存活：SSE 长连接空闲时需确认部署链路（nginx/网关的 idle timeout）不会切断——runBus buffer + 重连补拉已兜底，但心跳/keepalive 间隔需与网关配置对齐；
8. AsyncTask 回调消息的 prompt 形态（注入消息的措辞、是否让模型必须显式确认收割完毕）需在实现时结合 prompt 测试调优。

## 参考链接

- Claude Code subagents: <https://code.claude.com/docs/en/sub-agents>
- Claude Agent SDK subagents: <https://code.claude.com/docs/en/agent-sdk/subagents>
- LangGraph subgraphs: <https://docs.langchain.com/oss/python/langgraph/use-subgraphs>
- LangGraph Send/Command: <https://docs.langchain.com/oss/python/langgraph/graph-api-send-command>
- OpenAI Agents SDK handoffs / tracing: <https://openai.github.io/openai-agents-python/handoffs/> · <https://openai.github.io/openai-agents-python/tracing/>
- OpenHands agent delegation: <https://docs.openhands.dev/sdk/guides/agent-delegation>
- smolagents multi-agents: <https://huggingface.co/docs/smolagents/en/tutorials/multiagents>
- Anthropic multi-agent research system: <https://www.anthropic.com/engineering/built-multi-agent-research-system>
