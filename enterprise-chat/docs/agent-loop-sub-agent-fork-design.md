# Agent Loop Sub-Agent（fork）设计 —— 分布式同级 run 版

> 状态：**v2.2 实施中**（v1 已实施：§5–§8 全部 v1 范围与 §6.6 主子会话树；v2 项——AsyncTask 回调、detached、`agent_definitions` 表——未实施；子会话续聊已落地）。修订记录：v1 选定「父 run 进程内嵌套 fork-join」；v2（2026-12-25）按新需求改版——**水平扩展多实例、子 run 为与主 run 同级的独立 run、可运行在其他实例、主 Agent 经数据总线与子 run 沟通协调并负责其启动与退出**；v2.1（2026-12-26）工具曾更名 fork → delegate（当时实现为「全新上下文委派」，Unix fork 语义不符），子会话续聊落地；**v2.2（2026-12-30）语义回归 fork 并全面更名回 fork——子 run 不再是全新上下文，而是继承主 agent 的完整当前上下文（system 消息 + 全部历史消息），服务端在其后拼接任务消息作为子 agent 的用户输入；标识符/env/文档从 delegate 全量更名回 fork（`#sub-` 会话 id 约定与分支名保留）**；**v2.3（2026-12-30）「概览即历史」派发模式——不新增 overview 参数（会随每次派发重复），`buildForkMessages` 截尾时保留派发消息的文本内容（剥 tool_calls），父 agent 派发前输出的计划/大纲（大任务可先与用户确认）天然被子 agent 继承**；**v2.4（2026-12-30）fork 首调提示词缓存对齐——子 run 原样回放父的完整模型可见工具定义（`inheritTools`），历史中的 `reasoning_content` 与 `[Step budget]` 注入语不再剥除/过滤，消除子首调与父末次请求的三处前缀分叉（tools 块第 0 字节 / 首条带推理链 assistant / 首条注入语），执行权限由「定义不可见」改为 executeCall 白名单闸**。前置阅读：`docs/agent-loop-multi-instance.md`、`services/agent-loop/loop.ts`、`manager.ts`、`run-bus.ts`。

## 1. 背景与目标

现状：server 端 agent 循环是「以 run 为单位的无状态设计」，状态分布在 JSONL trace（按 `sessionId/runId.jsonl` 分文件）、DB（dynamic-state / chat 消息 / usage / error_logs）与进程内存（manager 的 runs Map、事件 buffer、pending 审批 round-trip），多实例由 Redis runBus 镜像/路由。

目标（v2 需求）：

1. **水平扩展**：fork 出的子 run 可被调度到任意实例执行，负载可在实例间摊开；
2. **同级 run**：子 run 是一次正式 run（走 `manager.startRun` 同一代码路径），不是父 run 进程内的嵌套循环；
3. **总线协调**：主 Agent 与子 run 通过 runBus 既有原语通信（事件、结果、取消、审批转发）；
4. **主 Agent 负责子 run 的启动与退出**：fork 启动、join 收取结果、退出时级联取消、孤儿兜底回收；
5. **主子会话树**：子 session 挂在主 session 下，用户在会话列表点开即可查看子 session 的完整会话记录（子 agent 的对话、工具卡全过程）。

非目标（v1）：detached 后台子 run（fork 即返回、子 run 跨父 run 存活）——v2 阶段；用户手动与子 run 对话；子 run 的孙代递归（depth = 1）。

## 2. 已核实的现状事实（设计前提）

1. **每 session 单活跃 run**：`manager.ts` 的 `runs: Map<sessionId, RunEntry>`，新 run abort 旧 run。它是 `peekLastTurn`（trace mtime 序 → turn 单调）、sessionOwners、runBus 注册路由的地基。
2. **事件扇出链**：`startRun` 的 emit 闭包把事件推进 内存 buffer → SessionPersister → Redis runBus → SSE subscribers；seq 由 `AgentLoop.emit` per-run 分配，SSE 重连按 `seq > fromSeq` 补拉。
3. **runBus 跨实例原语已齐备**（本次设计不新增总线协议，只加一个 job 通道）：`publishEvent`（事件镜像 + buffer 重放）、`registerRun/settleRun/lookupRun`（run 注册表）、`requestCancel`（取消路由到 owner 实例）、`requestRespond`（审批/前端结果路由到 owner 实例）；routes 层已实现「run 不在本实例 → lookupRun → requestRespond/requestCancel 转发」。
4. **pending round-trip** 以 `(sessionId, runId, callId)` 为 key，天然支持任意 run。
5. **沙箱**：`runInAgentContext`（AsyncLocalStorage）携带 projectRoot 路径沙箱；整个 run 在其中执行。
6. **消息上下文在客户端**：`body.messages` 由客户端组装传入；子 run 的上下文将由服务端构造（见 §5.3）。
7. **工具调度顺序执行**：批量并行子 run 必须用「一次 fork 调用带 tasks 数组」实现，不改调度器。

## 3. 开源调研摘要

| 方案 | 形态 | 关键借鉴 |
|---|---|---|
| Claude Code（Task tool） | 独立 system prompt + 工具白名单 + model；全新上下文；只有最终消息回传 | 委派 prompt 四要素（objective/输出格式/工具指引/边界）；maxTurns → partial |
| OpenAI Agents SDK（asTool） | 嵌套 run，tool result 回传 | trace 用 span 树（parent_id）——对应我们的 parentRunId 字段 |
| LangGraph（Send/subgraph） | map-reduce fan-out；checkpoint 按 thread_id | interrupt 沿调用栈传播 → 对应取消级联；per-invocation 持久化贴合无状态 run |
| OpenHands（DelegateTool） | spawn(ids) + delegate(tasks)，阻塞合并、逐子代理报错 | 具名子代理、同 workspace、独立会话；本设计在其形态上改用 fork 上下文语义 |
| smolagents（managed_agents） | 子 agent 与工具同等级，name + description | description 决定委派时机 |

Anthropic《multi-agent research system》工程要点（全部采纳）：并行 3–5 个 subagent；大产物写文件只回传引用；token ~15× 需要 effort 缩放与硬预算；异步化的结果协调/状态一致性/错误传播是三大难点——所以 v1 保持同步 join，同级 run 只解决「在哪执行」，不改变 join 语义。

## 4. 核心决策

### 4.1 子 run = 正式 run + synthetic sessionId 命名空间

子 run 走 `manager.startRun`，与主 run 完全同级。为了让它复用（而不是打破）「每 session 单活跃 run」等全部不变量，子 run 使用**合成的子 sessionId**：

```
childSessionId = `${parentSessionId}#sub-${childRunId.slice(0, 8)}`
```

- 一次 fork 的 N 个 task = N 个独立子 session，每个子 session 内恰好一个 run——现有 manager/runBus/pending/trace 语义原样成立，主/子在每一层天然隔离；
- `#` 在 trace 路径 sanitize 中被替换为 `_`，不影响存储；Redis key 合法；
- **否决的替代**：manager 键改造为 `(sessionId, runId)` 复合键——侵入面大（sessionOwners、isRunning、listRunningSessions、runBus 全部 key 语义都要动），且 `peekLastTurn` 的 mtime 依赖仍需另行处理；synthetic sessionId 让所有这些「零改动」。

代价与对策：会话列表/管理端会出现 `#sub-` 条目，需要按主子树归并展示（§6.6）——这个「代价」正好被主子会话树需求转化为产品能力：synthetic sessionId 天然就是用户可点开查看的子会话身份。

### 4.2 放置调度：local-first + Redis work queue

- 默认 local-first：父实例有空闲 fork 槽位（`AGENT_LOOP_FORK_SLOTS`，默认 4）则本地执行，否则任务入 Redis Stream `agentloop:fork:queue`，各实例以 consumer group 抢占执行（含父实例自己）；
- 数据面约束：子 run 的 file/shell 工具作用于 projectRoot。**多实例水平扩展要求 projectRoot 位于共享卷**（所有实例同一路径可见），否则调度必须 sticky 到持有该项目的实例（`AGENT_LOOP_FORK_PLACEMENT=sticky`，按 runBus run 注册表查父 run 所在实例并在其上排队）。部署前提写入 §8；
- 消费者取到 job 后 `startRun`（子 synthetic sessionId），注册进 runBus——此后 cancel/respond/事件路由全部走既有机制。

### 4.3 协调协议：复用 runBus 原语，仅新增 job 通道

| 方向 | 通道 | 说明 |
|---|---|---|
| 父 → 调度 | `agentloop:fork:queue`（新增，唯一新通道） | ForkJob：childSessionId、父归属、agent 定义、task、预算 |
| 父 → 子 | `ch:cancel:<childSessionId>`（既有） | 取消级联 |
| 子 → 父（流） | `ch:events:<childSessionId>` + events buffer（既有） | 父订阅子事件流（进度、审批卡、loop.done） |
| 子 → 父（结果） | 子事件流中的 `loop.done`（既有） | 最终 assistant 消息 + reason，无需新协议 |
| 客户端 → 子 | `ch:respond:<childSessionId>`（既有） | 审批应答跨实例转发 |

### 4.4 失败不自动重试

Agent run 非幂等（可能已写文件/发消息）。实例崩溃 → job lease 过期后由其他实例通过 `XAUTOCLAIM` 认领，认领者先 `lookupRun(childSessionId)`：仍在跑则只接管订阅，已死则标记 `failed` 回传父——**绝不重跑**。

## 5. fork 工具协议

### 5.1 工具 schema（对模型暴露）

```jsonc
{
  "name": "fork",
  "description": "Fork yourself into one or more sub-agent runs to execute tasks in parallel. Each sub-agent INHERITS your full current context (system prompt + conversation history + tool list, assembled server-side) and returns only a final summary — including the plan/outline you wrote BEFORE this call, so for large deliverables agree on the outline (with the user) first, then fork. State the division of labor in the call text / per-task fields so siblings do not duplicate work. Use for parallel research, bulk exploration, or isolated subtasks. Sub-agents share the project directory: have them write large outputs to files and return only file references plus a short summary.",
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
| `worker` | 全量 server 工具，不含 fork | 继承父 | 可写文件、跑命令 |

v2 做 DB 表 `agent_definitions`（name/description/tools/model/system_prompt），管理端 CRUD，进 registry instruction。

### 5.3 子 run body 构造（v2.2：fork 上下文）

```ts
{
  sessionId: childSessionId,          // synthetic，见 §4.1
  // fork 上下文：主 run 的完整当前消息数组拷贝（含首位 system 消息），
  // 截掉尾部本轮 fork 调用自身的 assistant(tool_calls) 段（OpenAI 协议要求
  // tool_calls 后必须紧跟对应 tool 消息），再拼接任务消息——历史消息与
  // 用户消息在服务端连接（buildForkMessages + buildChildTaskPrompt）。
  messages: [...forkMessages, { role: 'user', content: buildChildTaskPrompt(task, context, agent) }],
  instruction: undefined,             // 历史首位已带父 system 消息，再设会双 system；
                                      // 仅当 fork 快照为空（无历史）时回落预设 systemPrompt
  tools: agentDef.tools,              // 预设白名单（explore 只读 / worker 全量减 fork）——
                                      // v2.4 起仅作执行闸（executeCall），模型可见集见 inheritTools
  inheritTools: parentTools,          // v2.4：父的完整模型可见工具定义原样回放（缓存对齐）；
                                      // ToolDefinition 为纯 JSON，本地与队列两路径均可透传
  model: agentDef.model ?? body.model,
  provider: body.provider,
  projectRoot: body.projectRoot,      // 沙箱与 AGENTS.md 注入一致
  userEmail: body.userEmail,
  permissionMode: body.permissionMode,
  maxSteps: agentDef.maxSteps ?? DEFAULT_CHILD_MAX_STEPS,
  frontendTools: [],                  // 子 run 无前端工具
  runKind: 'sub',                     // manager/persister 按此分流
  parentSessionId, parentRunId, depth,
  subTask: task,                      // 裸 task，写 agent_sub_runs.task（树 UI 显示用）
}
```

**fork 上下文快照（buildForkMessages）**：父 loop 把 run 的活跃 `messages` 数组（引用）交给 `toolCtx.fork.forkMessages`；fork 工具在 execute 时构造一次快照，同一次调用的 N 个 task 共用。处理规则：

1. **截尾**：从尾向前找最后一个 `role==='assistant' && tool_calls` 消息（即本轮 fork 调用本身），`slice(0, 该索引)`——恰好得到上一轮结束时的干净历史；不截会产生「assistant tool_calls 未紧跟对应 tool 消息」的非法序列；**v2.3：截尾时若该消息带非空文本内容，保留一条只含 content、剥掉 tool_calls 的 assistant 消息在快照尾部（assistant 纯文本消息协议合法）——模型惯于把概览文字与 fork 调用写在同一条消息里（"我将派 3 个子 agent 分别负责…" + tool_calls），不保留则概览静默丢失**；
2. **保留** assistant `reasoning_content` 与 `[Step budget]` 注入语（v2.4 改动，原为剥离/过滤）——两者都在父已缓存的请求前缀里，剥除即在前缀中分叉（首条带推理链的 assistant / 首条注入语处），子首调缓存命中归零；子 agent 对注入语的语义困惑由任务消息一行说明化解（「[Step budget] 属于父 run，忽略之」）；
3. **总量闸**：`FORK_CONTEXT_MAX_MESSAGES`（默认 200）、`FORK_CONTEXT_MAX_TOTAL_CHARS`（默认 120k），超限从最旧的非 system 消息开始丢弃；消息已在每次模型调用前被 `compactToolResults` 原地压缩，快照天然继承压缩形态；
4. **（v2.4）工具定义回放**：父 loop 经 `toolCtx.fork.getTools()`（live getter，fork execute 时读取，mid-run siege 刷新自动反映）把当次调用发给模型的完整 tools 数组（server defs + 前端 defs）交给 fork 工具；子 body `inheritTools` 原样带回，子 loop 直接用作可见集（跳过按池解析）；
5. 远端放置路径经 `ForkJob.messages` / `ForkJob.inheritTools` 随队列整包 JSON 透传，跨实例不丢失。

取代 v2.1 的 parentConversation 摘要注入（最近 5 条 user 消息）——fork 的完整历史是其严格超集，`buildParentConversation` 与 `DELEGATE→FORK PARENT_CONTEXT_*` 常量已删除。成本提示：fork 语义下每个子 run 的 prompt = 完整主上下文，N 个并行 fork ≈ N× 输入 token，由总量闸 + 槽位/step 预算控制。

**概览即历史（v2.3 派发模式）**：子 agent 缺「全局主旨」的问题不加 overview 参数解决（会随每次派发/N 个 task 重复，且父 agent 派发时本来最清楚计划）——概览直接写在父会话里，作为普通消息被快照继承：多部分交付物（长文、方案）先输出大纲/计划为消息，大任务先与用户确认大纲再派发（确认轮结束 → 用户回复 → 下一轮 fork，快照天然带上大纲 + 用户确认意见）；分工边界写在 fork 调用随附文本或 per-task 字段。该模式依赖两处引导（loop.ts fork 提示词段 + 工具 description）与截尾保留派发文本（规则 1 v2.3）。已知局限：概览质量取决于父 agent 的纪律（提示词引导缓解）；兄弟任务可见性靠文字传达，无自动注册表；子 run 结果不回流更新概览（AsyncTask 回调，见 §6.7 / §10）。

**fork 首调缓存对齐（v2.4）**：前缀缓存（OpenAI/DeepSeek 自动、Anthropic cache_control）按请求序列逐字节匹配，渲染顺序为 `[tools] + [system] + [messages]`，子 run 首调相对父末次请求存在三处前缀分叉，任一存在即命中归零：① tools 块第 0 字节——原设计子 run 只见预设白名单解析出的定义，与父全量集不同；② 历史中 assistant `reasoning_content` 被剥除；③ `[Step budget]` 注入语被过滤。v2.4 三处全修：`inheritTools` 原样回放父 tools，执行闸移至 executeCall——白名单 = 子 run 自身池解析出的 definitions 名集（与原「定义不可见」的可达语义 1:1 等价，含 resolveToolsForSession 恒定追加的 siege；siege mid-run 刷新同步更新）；历史不再剥 reasoning / 不过滤注入语（语义代价：子 agent 可见父的 budget 提示与推理链——前者由任务消息说明行化解，后者与父 run 自身的逐轮回放行为一致）。对齐后子首调命中至父历史末尾，仅追加的派发文本 + 任务消息为增量 uncached。已知代价：子 agent 可见不可执行的工具定义，误调用浪费一步（闸返回明确错误引导其继续）；防 fork bomb 由执行闸兜底（fork 不在预设白名单）。前提与局限：provider 须把 `reasoning_content` 计入缓存前缀且接受输入携带（本仓库父 run 已逐轮回放、网关接受；严格校验的上游——如 DeepSeek 官方 reasoner——会 400，该优化自动失效）；实际命中数字待实测（usage 表 `cacheReadTokens` 对比父末次 vs 子首调）。

**共享提示词模块（prompt-modules.ts）**：子 run 与主 run 走同一条 `buildSystemPrompt` 管线，服务端对**每个 run**（主+子）追加 `SAFETY_SECTION`（安全防御 6 节）与 `OUTPUT_FORMAT_SECTION`（LaTeX / Mermaid / ECharts / SVG 输出约定）——子会话树 UI 独立渲染子气泡、summary 桥接回父流，子代理必须遵守与主 agent 相同的输出格式。这两段原在客户端 `instruction.{enter,desk}.md` 中各存一份（已删除），`prompt-modules.ts` 是唯一维护点；角色级指令仍按构建变体留在客户端 md。部署顺序：先发服务端，再发使用删段后 md 的客户端包（旧客户端只是临时重复注入，反序则会丢段）。

## 6. 详细设计

### 6.1 事件桥接与 seq 重编

子事件是独立 seq 空间，直接进父流会破坏 SSE `fromSeq` 补拉。桥接层：

- 父端 fork tool 为每个子 run 建立 **ChildEventSource**：本地放置 → `manager.subscribe(childSessionId)`（含 buffer 回放）；远端放置 → 订阅 `ch:events:<childSessionId>` + 回放 Redis events buffer；
- 源事件经 **ChildEventBridge** 改写后交给父 loop 的 `adoptExternalEvent`（新增受保护方法：stamp 父流 seq + 推 subscriber，**不写父 trace**——子事件已由子实例写自己的 trace 文件，避免双写）：
  ```ts
  { ...event, seq: parent.nextSeq(), sessionId: parentSessionId,
    runId: childRunId, childSessionId, parentRunId, depth }
  ```
- 客户端零协议改动：子事件随父 SSE 到达，msgId 前缀含 childRunId 天然不冲突，UI 按 `childSessionId` 折叠进 fork 工具卡（v1 可只消费 tool.call/result + loop.done）；
- 父事件 buffer/runBus 镜像自动包含桥接后的子事件 → 客户端断线重连、多实例重放全部无感。

### 6.2 持久化与归因

- **子 run 复用 SessionPersister 写一份真实会话**（v2 修订：主子会话树需求，见 §6.6）：`runKind: 'sub'` 时 manager 照常挂 SessionPersister，只是 options 传入 `childSessionId` 与 `parentSessionId`——子 run 的对话（assistant 气泡、工具卡、审批卡）持久化为 `Session` 表中一行**独立的子会话记录**，挂在父会话下。父会话消息列表完全不受污染（sessionId 不同，物理隔离）；
- **Session 表挂钩**：新增可空列 `parentSessionId`（索引）。SessionPersister 写子会话行时带上；主子树查询/归并以此为据（不依赖 `#sub-` 命名约定做查询，命名约定仅作兜底识别）；
- **agent_sub_runs 索引表**（可选，推荐）：childSessionId、parent_session_id、parent_run_id、agent、task、status（running/completed/partial/error/cancelled）、summary、started_at/ended_at、usage 汇总。供管理端审计、会话树的状态徽标（运行中/已完成/失败）与孤儿判定，避免树 UI 反复 lookupRun；
- **trace**：子 run 事件由子实例照常写 `<dataDir>/agent-traces/<childSessionId>/<runId>.jsonl`（`#`→`_` 自动 sanitize），与父 trace 分目录，零改动获得树形账本；`peekLastTurn` 只扫父 session 目录，不受子 run 干扰；
- **usage**：子 run `recordUsage` 的 `agent` 字段标 `sally-agent-loop:fork` 并带 parentRunId，账单可按主 run 聚合。

### 6.3 生命周期：主 Agent 负责启动与退出

```
启动   fork tool → placement 决策（local 槽位 / 入队）→ worker startRun(子 body)
       → 子实例 registerRun → 父订阅子事件流
join   fork tool await 全部子 run 的 loop.done（本地=handle promise；远端=事件流）
       join 超时（AGENT_LOOP_FORK_JOIN_TIMEOUT_MS，默认 15min）→ cancel + partial 回传
退出   父 run finally：对全部 live 子 run 逐个 requestCancel(childSessionId)（级联取消）
       —— 正常完成/abort/异常路径统一走这一步
孤儿   子 worker 每 30s lookupRun(parentSessionId)：
       父 run 注册消失（父实例崩溃）且本 run 非 detached → 子 run 自行 abort → status=cancelled
```

- 取消级联复用既有 `requestCancel` → owner 实例 `onCancel` → abort signal → 子 run 走正常 aborted 收尾（trace/persister/结算全部既有路径）；
- 主 run 的 abort signal 同时中断父端 join 等待（Promise 以 AbortError 结束，进入级联取消）；
- v1 强制 join（fork 调用返回前所有子 run 已终结），不存在比父活得久的子 run——这是「主 Agent 负责退出」的强保证；detached 模式见 §9 v2。

### 6.4 审批与前端工具

- 子 run 审批卡：子实例 emit `approval.request`（key `(childSessionId, childRunId, callId)`）→ 事件流到父 → 桥接进父 SSE → 客户端渲染（标注「来自子代理 <name>」）→ 用户应答 POST `/respond`（sessionId=childSessionId）→ 路由层 lookupRun 不在本实例 → `requestRespond` 转发 owner 实例 → settle。**全链路既有机制，零新协议**；
- 子 run 继承父 `permissionMode`；`allow-always`（DB 白名单）与 `rememberRunApproval` 是 per-session 的——子 session 是新 key，**不继承父的会话级放行**（安全上宁可多问一次）；allow-always 白名单按 userEmail 全局生效，不受影响；
- v1 子 run `frontendTools = []`。

### 6.5 容量与成本闸

| 闸 | 默认 | env |
|---|---|---|
| 单次 fork 并发子 run | 5 | 常量/工具 schema maxItems |
| depth | 1 | `AGENT_LOOP_FORK_MAX_DEPTH` |
| 实例 fork 槽位 | 4 | `AGENT_LOOP_FORK_SLOTS` |
| 子 run step 预算 | 20 | `AGENT_LOOP_SUB_MAX_STEPS` |
| join 超时 | 15min | `AGENT_LOOP_FORK_JOIN_TIMEOUT_MS` |
| 每用户全局并发 | 沿用现有 per-user 上限（子 run 计入，runBus 全局口径） | `AGENT_LOOP_MAX_CONCURRENT_RUNS_PER_USER` |

主 agent system prompt 增加 effort 缩放规则（简单任务不 fork；调研类 2–3 个并行）。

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
- 主会话聊天区的 fork 工具卡提供「查看子会话」入口（childSessionId），与树入口等价。

**只读边界（v1）与续聊方向（已确认的产品路线）**：v1 子会话视图不提供输入框——子 run 的输入只能来自主 agent 委派。**已确认后续开放子会话续聊**，且续聊不依赖 detached 模式：fork 调用 join 完成后子会话即一个普通的已完成会话（独立 Session 行、owner、dynamic-state、消息历史齐备），用户发消息 → 按普通会话语义对 childSessionId 起新 run（`POST /run`，上下文由客户端照常组装）即可续聊。v1 无需为此做任何额外改造，只需在 v2 放开输入框并处理两个细节：续聊 run 的 usage 归因（仍挂 parentSessionId 便于聚合，但 agent 标记为普通会话）；续聊时父 run 已结束，不存在 join 冲突。detached 后台子 run（fork 未完成前用户即可介入）是另一件独立的事，见 §9 v2。

### 6.7 长任务与回调机制（AsyncTask）

**v1 的答案（同步 join = park，不是空转）**：子 run 时间长时主会话确实要等，但等待的性质是 park——fork tool 在 `executeCall` 内挂起一个 promise（复用 pending 的 park/settle 模式），此期间：不调模型（无 LLM 请求挂起，无 provider 超时风险）、不消耗父 run 的 step 预算、SSE 由 buffer/心跳维持，子 run 进度经桥接事件实时可见。等待上限 = `AGENT_LOOP_FORK_JOIN_TIMEOUT_MS`，超时 → cancel 子 run + partial 回传。

**回调原语已存在**：`pending.ts` 的 park/settle（approval、frontend tool 就是「立即挂起、稍后由 `/respond` 回调 settle」的现成实现）+ runBus `requestRespond` 跨实例路由。AsyncTask 机制 = 把这套原语从「审批/前端工具」推广到一切长任务。

**AsyncTask 设计（v2）**：

1. **AsyncTaskRegistry**（per run）：`{ id, kind: 'fork' | 'shell' | 'mcp', label, settle(complete|fail|cancel) }`；
2. **fork 异步模式**：`fork(tasks, mode: 'join'（默认）| 'nowait')`：
   - `nowait`：立即返回 task handles（tool result：`spawned: [id...]`），父模型当轮即可继续输出文本告知用户、或做其他工作；
   - **回调注入**：loop 结束条件从「模型无 tool call」放宽为「无 tool call **且** 无 pending async task」。模型无 tool call 但有 pending 任务时，run 不结束，emit `turn.wait`（客户端显示「等待后台任务」），park 等待回调；任务完成 → registry settle → 以 `role=user` 的系统事件消息注入（`[async callback] fork id=X completed: <summary>`）→ 进入下一 step 由模型消化；全部收割后才发 `loop.done`；
   - 语义约束：run 生命延长到全部 nowait 任务终结——仍是「主 Agent 负责退出」，只是从「同步等待一个 tool call」放宽为「run 收尾前收割全部异步任务」；
3. **长工具调用同样适用**：bg 模式工具（`shell` 的 `run_in_background`、耗时 mcp 调用）execute 立即返回 job id，完成时走同一条回调注入路径；模型也可用 `task_status` 工具主动轮询（对齐 Claude Code `run_in_background` + `BashOutput` 模式）；
4. **API 约束**：OpenAI 协议要求 assistant tool_calls 必须紧跟对应 `role=tool` 消息，异步结果无法事后「补回原 tool result」——所以回调一律以后续 turn 的注入消息表达（fork 原调用拿到占位 result，真实结果走 callback 消息）。这是 LangGraph/OpenHands/Claude Code 一致的形态；
5. **防护**：run 级 idle 上限（`AGENT_LOOP_RUN_MAX_IDLE_MS`，默认 30min，超过 → 取消全部 pending 任务并 wrap-up）；pending 任务数量上限；park 期间允许模型继续 fork（depth/children 闸照常生效）。

**v3 detached（最终形态）**：run 可以真正结束，回调由 manager 以「向父会话注入消息起新 run」的方式唤醒——打破「一次输入 = 一个 run」，需客户端配合处理非用户输入触发的 run（v1/v2 的注入都发生在同一 run 内，无此问题）。

## 7. 事件类型扩展

`AgentEvent` 增加可选字段：`parentRunId?: string`、`depth?: number`、`childSessionId?: string`（仅桥接事件携带）。`run.start` payload 增加 `runKind?: 'main' | 'sub'`；新增事件 `turn.wait`（payload：pending async task 列表，v2 AsyncTask 机制使用）。

## 8. 部署与配置

- 跨实例调度要求 `REDIS_URL` 已配置（runBus enabled）；未配置时 fork 全部本地执行（placement 恒为 local），行为退化为单实例多子 run——**同级 run 架构在单实例下同样成立**；
- 共享存储：placement=auto（可跨实例）时，projectRoot 必须是共享卷；否则 sticky；
- 新增 env：`AGENT_LOOP_FORK_PLACEMENT=auto|local|sticky`、`AGENT_LOOP_FORK_SLOTS`、`AGENT_LOOP_FORK_MAX_DEPTH`、`AGENT_LOOP_SUB_MAX_STEPS`、`AGENT_LOOP_FORK_JOIN_TIMEOUT_MS`、`AGENT_LOOP_RUN_MAX_IDLE_MS`（v2 AsyncTask）、`AGENT_LOOP_MAX_ASYNC_TASKS`（v2）。

## 9. 实施拆解

**v1（分布式同级子 run，同步 join）**

1. synthetic sessionId 规则 + `runKind: 'sub'` 贯穿 manager/persister/usage；
2. runBus 新增 fork job Stream（入队 + consumer group + lease/claim + 不重试语义）；
3. fork tool：tasks fan-out、ChildEventSource（local/remote 两态）、ChildEventBridge、join 与级联取消（父 run finally）；
4. `AgentLoop.adoptExternalEvent`（stamp seq + subscriber，不写 trace）；
5. 子会话持久化：SessionPersister 复用（childSessionId/parentSessionId options）+ `Session.parentSessionId` 列 + `agent_sub_runs` 索引表；
6. 子 run 孤儿回收（父 run 注册检查）；
7. 主子会话树：列表 API 过滤/子会话拉取 + 客户端树形会话列表 + 子会话只读视图（复用消息渲染与 re-attach 订阅）+ fork 卡「查看子会话」入口；
8. 客户端（主会话侧）：fork 卡片 + 子事件折叠渲染 + 审批卡子代理标注；
9. 内置 explore/worker 定义 + effort 规则进 prompt。

**v2**：子会话续聊开放（输入框 + 续聊 run 归因，见 §6.6）；**AsyncTask 机制**（registry + `fork` nowait 模式 + bg 工具 + 回调注入 + `turn.wait`，见 §6.7）；detached 后台子 run（fork 即返 task handle、`fork_status`/`fork_collect` 工具、子 run 跨父存活、子 run 独立重连）；DB `agent_definitions` 声明式子代理；子 run 明细折叠 UI 强化。

**v2.2（fork 语义回归 + 全面更名回 fork，本版实施）**

1. `buildForkMessages`（截尾 tool_calls 段 / 过滤 step-budget 注入 / 剥 reasoning_content / 总量闸）+ `toolCtx.fork.forkMessages`（父 loop 传活跃 messages 引用，fork 工具 execute 时快照一次、N 个 task 共用）；
2. 子 body fork 模式：`messages = [...forkMessages, 任务消息]`、`instruction` 不设（历史首位已带 system）、预设工具白名单保留；`ForkJob.messages` 随队列整包 JSON 透传；
3. 删除 parentConversation 注入（`buildParentConversation` + 常量 + `ForkJob.parentConversation`）——fork 完整历史是其严格超集；
4. enterprise + desk 两份 server 与 chat-list 客户端全量更名 delegate → fork（工具名、ForkJob/ForkTask、env、Redis stream、usage/session 归因标签、卡片文案与 parser）；**工具名变更 → server 与 client 必须同发**；
5. 持久化零污染前提已核实：persister 只写 `fallbackUserMessage`（= body.messages 最后一条 user 消息，fork 时即任务消息）+ run 产物，fork 注入的历史不进子会话行/树/记忆。

**v2.3（概览即历史派发模式，本版实施）**

1. `buildForkMessages` 截尾规则增强：被截的派发消息（fork 调用所在 assistant(tool_calls)）若带非空文本内容，保留一条剥掉 tool_calls 的纯 content assistant 消息在快照尾部——「派发前先输出概览/大纲」在模型把概览与 fork 调用写在同一条消息时不再丢失；
2. 不新增 fork 工具 overview 参数（否决理由：随每次派发重复、单一事实源应在父会话）；提示词引导两处：loop.ts fork 段新增「Overview before dispatch」规则（先输出大纲、大任务先与用户确认、分工写进调用文本/per-task 字段）+ 工具 description 同步；
3. enterprise + desk 两份 server 同步（buildForkMessages / fork 提示词段 / 工具 description 逐字一致）。

**v2.4（fork 首调缓存对齐，本版实施）**

1. `AgentRunBody.inheritTools` + `RunToolContext.fork.getTools`（live getter）+ `ForkJob.inheritTools`（纯 JSON 可透传）；子 loop 启动时以 `inheritTools` 直接覆盖可见定义集，执行白名单 `allowedToolNames` 在覆盖前从自身池解析结果捕获（siege mid-run 刷新同步）；
2. `buildForkMessages` 不再剥 `reasoning_content` / 过滤 `[Step budget]`（截尾与总量闸不变）；`buildChildTaskPrompt` 增两行说明（budget 注入语属父 run、可见≠可执行）；
3. `executeCall` 白名单闸：`inheritToolsMode && !allowedToolNames.has(name)` → 错误 result（不执行、不抛异常），错误文案列出可用工具引导继续；fork.ts description + 任务提示同步；
4. enterprise + desk 两份 server 同步（desk 无队列路径，仅本地投放）；冒烟 18 断言全过（快照保留 reasoning/nudge、inheritTools 透传、instruction 回落语义不变）。

**v3**：跨项目/跨机调度（projectRoot 非共享时的 content-addressed 同步）、子 run 结果增量订阅（不等 loop.done 的流式 join）。

## 10. 风险与开放问题

1. **共享卷假设**：placement=auto 依赖所有实例看到同一 projectRoot；若实际部署是各自本地盘，必须 sticky，水平扩展收益打折——需与部署形态确认；
2. 子 run 审批卡在父会话 UI 中的归属展示（父卡片下嵌套 vs 平铺标注）需 UI 定稿；
3. fork 风暴：模型连续多轮 fork 的总量控制（除单次 maxItems 外，是否加「单 run 累计子 run 数」上限）；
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
