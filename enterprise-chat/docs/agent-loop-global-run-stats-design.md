# Agent Loop 跨实例运行数统计方案

> 状态：**方案草案（待实施）**
> 日期：2026-12
> 涉及模块：`enterprise-chat/server/src/services/agent-loop`（run-bus / manager）、`enterprise-chat/server/src/routes`（agent-loop / admin-users）、可选 `enterprise-chat/web-admin`
> 适用端：仅企业端（桌面端无 run-bus，单实例，行为不变）

## 1. 背景

企业端支持多实例部署，`agent-loop` 的 live run 注册表是**进程内**的 `Map`：

- [manager.ts](../server/src/services/agent-loop/manager.ts#L25) `const runs = new Map<string, RunEntry>()`；
- [manager.ts](../server/src/services/agent-loop/manager.ts#L207-L229) 的 `countRunningRunsByEmail()` / `listRunningSessions()` 都只遍历本进程的 `runs`；
- [routes/agent-loop.ts](../server/src/routes/agent-loop.ts#L66) 的每用户并发上限、[routes/agent-loop.ts](../server/src/routes/agent-loop.ts#L145-L151) 的 `GET /api/agent-loop/statuses`（会话列表「运行中」标记数据源）、[admin-users.ts](../server/src/routes/admin-users.ts#L99-L114) 的 `GET /api/admin/stats` 全部基于本地数据。

代码注释已标注该限制：「一期只统计本实例的 live runs；多实例部署下的全局限额需经 run-bus 汇总，暂未实现」。

跨实例能力目前由 [run-bus.ts](../server/src/services/agent-loop/run-bus.ts) 承担（Redis）：

| Key | 结构 | 用途 | TTL |
|---|---|---|---|
| `agentloop:run:<sessionId>` | string → `{runId, instanceId, email}` | run 路由（跨实例 cancel / respond / events） | 2h |
| `agentloop:events:<sessionId>` | list | 事件重放缓冲 | 1h |
| `agentloop:alive:<instanceId>` | string | 实例心跳（存活判定） | 20s，7s 刷新一次 |

`agentloop:run:<sessionId>` 理论上可作为全局 run 的"真相源"，但它**只能按键查**（`GET agentloop:run:<sessionId>`），无法枚举，也没有"这条 run 还活着吗"的批量视图——单靠它做聚合只能 `SCAN`，代价高且阻塞。

## 2. 目标与非目标

**目标**

1. 任意实例都能回答「当前全局有多少个 run 在跑」；
2. 任意实例都能回答「某用户全局有多少个 run 在跑」，用于每用户并发上限的**全局**判定（当前仅本地判定，多实例下会超卖）；
3. 让 `GET /api/agent-loop/statuses` 返回跨实例的 live runs，使会话列表「运行中」标记在多实例下正确；
4. `GET /api/admin/stats` 增加运行中数量，供管理端展示；
5. 实例异常退出后，其占用的计数能在有限时间内自动回收，无需人工清理；
6. `REDIS_URL` 未配置（单实例/开发环境）时行为与今日完全一致。

**非目标**

- 不做 run 的跨实例迁移（run 始终由启动它的实例持有）；
- 不做历史 run 的持久化统计（`trace.ts` 已有按会话的 run 记录，本方案不扩展）；
- 不做跨 Redis 集群的聚合（多个 Redis 实例即视为多个独立集群，各自统计）；
- 不改前端 `useSessionRunningIndicator`（它本地优先 + 快照兜底的策略对全局快照同样成立）。

## 3. 设计概览

新增一个**全局 live run 索引**（Redis ZSET），由各实例在 run 生命周期节点与心跳里维护，任何实例读一次即可聚合。

```
实例 A                                    Redis                             实例 B
  startRun ──► ZADD agentloop:runs:live ──► ┌──────────────────────────┐
  heartbeat(7s) ─► 批量刷新本实例成员 ─────► │ agentloop:runs:live      │◄── ZREMRANGEBYSCORE (-inf, now)  // 惰性 GC
  settle ────► ZREM 本实例成员 ───────────► │  member: run|inst|sess|  │◄── ZRANGE 0 -1  // 聚合读取
                                            │          runId|email     │
                                            │  score: 过期时刻(ms)      │
                                            └──────────────────────────┘
```

核心选择：**用 score 承载过期时间**，让"实例崩溃后残留成员"变成一次读时的惰性 GC 顺手清掉，不需要独立的 janitor 进程或额外的存活实例遍历。

## 4. 数据结构

### 4.1 新增 Key

| Key | 类型 | member | score |
|---|---|---|---|
| `agentloop:runs:live` | ZSET | `run\|<instanceId>\|<sessionId>\|<runId>\|<email>` | `now + LIVE_TTL_MS`（epoch 毫秒） |

约定：

- 字段顺序固定，`run` 为前缀（便于未来扩展其它类型成员时区分）；email 为空写空串；
- 分隔符用 `|`：`instanceId`/`sessionId`/`runId` 均为 UUID，email 走 `encodeURIComponent` 保证不含 `|`；
- member 可由 `(instanceId, sessionId, runId, email)` **确定性重建**，因此 `ZREM` 不需要先读回成员；
- 常量建议：`LIVE_TTL_MS = 30_000`（约为心跳周期 7s 的 4 倍，容忍偶发丢一次心跳）。

### 4.2 保留 Key

`agentloop:run:<sessionId>`、`agentloop:events:*`、`agentloop:alive:*` 全部保持现状，语义不变。新 ZSET 只是**索引**，不是路由真相源；任何索引与 `agentloop:run:*` 冲突时以 `agentloop:run:*` 为准（见 §8）。

## 5. 生命周期

### 5.1 注册（run 开始）

`registerRun(sessionId, runId, email)` 现有逻辑（写 `agentloop:run:<sessionId>`）之后追加：

1. 记入进程内 `trackedRuns: Map<sessionId, {runId, email}>`（run-bus 自己维护，不依赖 manager）；
2. `ZADD agentloop:runs:live <now+LIVE_TTL_MS> <member>`。

### 5.2 心跳刷新（保持存活）

现有 `HEARTBEAT_INTERVAL_MS = 7000` 的定时器内追加：遍历本进程 `trackedRuns`，对每条重新 `ZADD`（幂等，刷新 score）。

成本：每实例每 7s 一次 pipeline 写，条数 = 本地并发 run 数（通常个位数）。用 pipeline 合并，避免 N 次 RTT。

### 5.3 结算（run 结束）

`settleRun(sessionId, runId)` 现有逻辑之后追加：

1. `ZREM agentloop:runs:live <member>`（从 `trackedRuns` 取 email 重建成员）；
2. 从 `trackedRuns` 删除。

注意沿用现有保护：只有当 `agentloop:run:<sessionId>` 记录的 `runId` 与结算的 `runId` 一致或该 key 不存在时才删除，避免"新 run 取代旧 run"时误删新 run 的索引。

### 5.4 实例崩溃（自愈）

实例被 kill / OOM 后心跳停止 → `trackedRuns` 的成员 score 不再前移 → 过期后掉进过去 → 任意实例下一次聚合查询执行 `ZREMRANGEBYSCORE agentloop:runs:live -inf <now>` 时被清除。回收延迟 ≈ `LIVE_TTL_MS`（30s），与现有 `agentloop:alive:*`（20s）语义一致，比 `agentloop:run:*` 的 2h TTL 快得多。

## 6. 聚合读取

run-bus 新增两个导出：

```ts
interface GlobalRun { sessionId: string; runId: string; instanceId: string; email?: string }

/** 全局 live runs（已做惰性 GC + 同会话去重）。Redis 不可用返回 [] 并由调用方回落本地。 */
export async function listGlobalRuns(): Promise<GlobalRun[]>

/** 全局在跑数量：total 为全局总数，byUser 为该 email 的数量。 */
export async function countGlobalRuns(email?: string): Promise<{ total: number; byUser: number }>
```

实现要点：

1. 先 `ZREMRANGEBYSCORE agentloop:runs:live -inf now`（惰性 GC，顺带清理死实例残渣）；
2. `ZRANGE agentloop:runs:live 0 -1 WITHSCORES`；
3. 解析成员，格式异常的直接跳过（`try/catch`，脏数据不能打断接口）；
4. **按 sessionId 去重**，保留 score 最大者。原因：实例 A 被 kill、实例 B 随后为同一会话起新 run 时，A 的旧成员会在 30s 内与新成员共存，不去重会短暂高估 1；
5. `byUser` 在该列表上做 email 过滤计数（全局并发数规模很小，O(N) 足够）。

失败语义：Redis 抛错时 `console.warn('[run-bus] ... failed (degraded)')` 并返回 `null`（实现取此约定，区别于"确实没有 run"的 `[]`），由调用方回落到本实例计数，绝不向外抛异常——与现有 run-bus 的降级风格一致。

## 7. 对外接口改造

### 7.1 manager 层

```ts
/** 全局（跨实例）live runs；Redis 不可用时回落本实例。 */
export async function listRunningSessionsGlobal(userEmail?: string): Promise<{ sessionId: string; runId: string }[]>

/** 全局在跑数量；excludeSessionId 用于"新 run 取代旧 run"时排除自身会话。 */
export async function countRunningRunsGlobal(email?: string, excludeSessionId?: string): Promise<{ total: number; byUser: number; scope: 'global' | 'local' }>
```

`listRunningSessionsGlobal`：本地 `listRunningSessions(email)` ∪ 全局索引中 email 匹配的成员，按 sessionId 去重。

`countRunningRunsGlobal`：`scope='local'` 时沿用现有 `countRunningRunsByEmail`；`scope='global'` 时取 `countGlobalRuns(email).byUser`，并扣除 `excludeSessionId`（全局索引里该会话若属于同一用户则减 1）。

### 7.2 `GET /api/agent-loop/statuses`（[routes/agent-loop.ts](../server/src/routes/agent-loop.ts#L145-L151)）

改为 `await listRunningSessionsGlobal(email)`，前端无需改动，多实例下会话列表「运行中」标记自动正确。

### 7.3 每用户并发上限（[routes/agent-loop.ts](../server/src/routes/agent-loop.ts#L61-L69)）

```ts
const { byUser, scope } = await countRunningRunsGlobal(email, body.sessionId);
if (maxRuns > 0 && byUser >= maxRuns) → 429 AGENT_LOOP_CONCURRENCY_LIMIT
```

同时把 `console.warn` 里的日志补上 `scope` 与 `count`，便于排查"到底是谁占了配额"。原先注释里的「一期只统计本实例」随之更新。

> 注意这是"近实时"判定：两个实例可能在同一瞬间各自读到 `byUser = maxRuns - 1` 并同时放行，超卖 1。若需严格上限，把判定挪进 Redis 原子操作（Lua：GC + ZCARD + 条件 ZADD）。本方案默认接受该弱一致性——并发上限是保护性限流，不是计费口径；文档记为该可选增强项。

### 7.4 `GET /api/admin/stats`（[admin-users.ts](../server/src/routes/admin-users.ts#L99-L114)）

返回体增加三个字段（不破坏现有字段）：

```jsonc
{
  "users": 12, "admins": 1, "sessions": 1234, "messages": 5678, "models": 3, "providers": 2,
  "runningRuns": 5,          // 全局在跑的 run 数
  "runningInstances": 2,     // 索引中出现的活跃实例数（died 实例会在 TTL 后自动消失）
  "runtimeScope": "global"   // "global" | "local"（未配置 REDIS_URL 时为 local）
}
```

- `runningRuns` 直接取 `countGlobalRuns().total`；
- `runningInstances` 取 §6 列表里 distinct `instanceId` 数量；
- 管理端展示点为 [Dashboard.tsx](../web-admin/src/pages/Dashboard.tsx)（已消费 `/api/admin/stats`，见 [api/admin.ts](../web-admin/src/api/admin.ts#L96)），加一张卡片即可；本期可只做接口，前端展示另开需求。

## 8. 一致性与降级

| 场景 | 行为 |
|---|---|
| `REDIS_URL` 未配置 | `busEnabled() === false`，`listGlobalRuns()` 返回 `[]`，所有接口回落本地计数并带 `scope: 'local'`；与今日行为逐字节一致 |
| Redis 连接中断 | run-bus 内全部 `try/catch` + `console.warn`，聚合返回空 → 回落本地计数，接口不 5xx |
| 实例崩溃 | 引用成员在 `LIVE_TTL_MS`(30s) 内被惰性 GC 回收 |
| 同一会话被新 run 取代 | 新 run 注册新成员；旧成员随旧实例 settle 时 `ZREM`；跨实例残留靠 sessionId 去重 + TTL |
| 索引与 `agentloop:run:*` 不一致 | 以 `agentloop:run:*` 为准（`lookupRun` 仍做 `alive` 校验），索引只用于计数与列表 |
| 实例间时钟漂移 | score 由写入实例本地时钟生成，GC 用读取实例本地时钟比较；偏差 < 30s 无影响，建议部署侧保持 NTP |
| 多机房 / 多 Redis 集群 | 统计各自独立，属于部署约束，不视为缺陷 |

## 9. 性能

| 维度 | 量级 |
|---|---|
| 写（注册/结算） | 每次 run 生命周期 +2 次 ZSET 操作 |
| 写（心跳） | 每实例每 7s 一次 pipeline，条数 = 本地并发 run 数 |
| 读（statuses） | 每次会话切换 1 次 `ZRANGE` + 1 次 `ZREMRANGEBYSCORE`，规模 = 全局并发 run 数（预期 < 100） |
| 读（admin stats） | 低频（管理端打开时） |
| 空间 | ZSET 成员数 = 全局并发 run 数，无累积（settle 即删，异常 30s 过期） |

不使用 `KEYS`/`SCAN` 主键空间；`agentloop:runs:live` 键很小，不会退化。

## 10. 备选方案对比

| 方案 | 读成本 | 自愈 | 评价 |
|---|---|---|---|
| A. `SCAN agentloop:run:*` + 逐个 `EXISTS alive` | O(keyspace) + N 次 RTT，Redis 单线程下阻塞风险 | 依赖 `alive` | 零新增写入，但生产大 keyspace 不可接受 |
| B. 每实例 hash `agentloop:instance:<id>:runs` + 遍历存活实例求和 | O(实例数) 轮 RTT | 需显式清理死实例 hash | 结构直观，但多一轮"枚举存活实例"，且 hash 残留要靠 TTL 单独处理 |
| **C. 全局 ZSET + score 过期（推荐）** | 一次 `ZRANGE` | score 过期即回收，无 janitor | 复用现有心跳节奏，写入量可忽略，读放大最小 |

## 11. 实施清单

| # | 文件 | 改动 |
|---|---|---|
| 1 | `enterprise-chat/server/src/services/agent-loop/run-bus.ts` | 新增 `LIVE_TTL_MS`、`trackedRuns`、`liveMember()`、`listGlobalRuns()`、`countGlobalRuns()`；`registerRun`/`settleRun` 追加索引维护；心跳定时器追加批量刷新（pipeline） |
| 2 | `enterprise-chat/server/src/services/agent-loop/manager.ts` | 新增 `listRunningSessionsGlobal()`、`countRunningRunsGlobal()`；不改现有 `listRunningSessions`/`countRunningRunsByEmail`（保留本地语义，供测试与降级） |
| 3 | `enterprise-chat/server/src/routes/agent-loop.ts` | `/statuses` 改用全局版；并发上限判定改用 `countRunningRunsGlobal`；更新「一期只统计本实例」注释 |
| 4 | `enterprise-chat/server/src/routes/admin-users.ts` | `/stats` 增加 `runningRuns` / `runningInstances` / `runtimeScope` |
| 5 | （可选）`enterprise-chat/web-admin/src/pages/Dashboard.tsx` + `types/index.ts` + locales | 展示「运行中」卡片 |
| 6 | 文档 | 更新 `run-bus.ts` 头部对设计文档的引用路径 |

**不改动**：`packages/chat-list` 前端（`useSessionRunningIndicator` 逻辑不变）、`session-persist`、`trace`、桌面端（无 run-bus）。

## 12. 测试计划

| 场景 | 步骤 | 期望 |
|---|---|---|
| 单实例回归 | 不设置 `REDIS_URL` | `/statuses`、并发上限、admin stats 与今日一致，`runtimeScope = local` |
| 双实例可见 | 起 A、B 两实例共享 Redis；在 A 发起 run | B 的 `/statuses` 立即包含该 sessionId；两实例 admin stats 的 `runningRuns` 一致 |
| 结算回收 | 该 run 结束 | 两实例计数立即 -1（`ZREM`），`/statuses` 移除该会话 |
| 崩溃回收 | `kill -9` A 实例（run 在跑） | B 侧计数在 ≤ 35s 内回落，`/statuses` 移除；B 不报错 |
| 并发上限 | `AGENT_LOOP_MAX_CONCURRENT_RUNS_PER_USER=1`，在 A 起 run 后在 B 再发起 | B 返回 429（全局判定生效；改造前会放行） |
| 同会话取代 | 同一会话连续两次发消息 | 计数不出现 2（旧 run settle 后 `ZREM`，sessionId 去重兜底迟到场景） |
| Redis 宕机 | 停 Redis | 接口 200 且回落本地计数，日志有 `degraded` warn，不影响新 run 启动 |
| 脏数据 | 手动写入格式错误的 member | 聚合跳过该成员，其余计数正常 |

## 13. 风险

1. **弱一致超卖**：§7.3 的检查-后-写存在竞态，多实例下可能超卖 1 个 run。若需要严格上限，改为 Lua 原子判定（见 §7.3 备注）。
2. **Redis 成为统计单点**：Redis 不可用时统计退化为本地值，管理端数字会偏小——需在返回值里用 `runtimeScope` 明示，避免误判为"没人跑"。
3. **`trackedRuns` 与 manager 的 `runs` 可能不同步**：两者都在同一进程内由同一调用点写入（`registerRun`/`settleRun`），且 `settleRun` 在 `promise.finally` 中执行；若未来新增其它 run 终止路径，必须同步调用 `settleRun`（现状已覆盖 abort/supersede/正常结束）。
4. **sessionId 去重依赖索引 score 语义**：若未来把 score 改作他用，去重"保留 score 最大者"的规则需同步调整——在代码注释中写明 score 即过期时间戳。
