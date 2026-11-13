# Agent Loop 多实例部署方案（企业端）

## 1. 目标与约束

企业端未来将以多容器/水平扩容方式部署。Agent Loop 的运行时状态（run 注册表、事件 buffer、
cancel/respond 路由）目前都在单进程内存里，多实例下 `/status`、`/events`、`/cancel`、`/respond`
必须能跨实例路由。

约束：
- **不配置 Redis（`REDIS_URL` 为空）时行为与单实例完全一致**，desk 桌面端零改动；
- 实例重启 = 该实例上进行中的 run 丢失（可接受语义）：`/status` 返回 `running:false`，
  客户端按现有逻辑 restore DB（已落库部分完整）；
- 客户端前端零改动（HTTP/SSE 协议不变）；
- 落库无协调问题：每个 run 只在一个实例上执行，`SessionPersister` 是该会话的唯一写者，
  DB upsert 幂等。

## 2. 架构：Redis Run Bus（`services/agent-loop/run-bus.ts`）

| 职责 | 机制 |
|---|---|
| run 注册表 | `agentloop:run:{sessionId}` = JSON `{runId, instanceId, email}`，EXPIRE 2h |
| 实例存活 | `agentloop:alive:{instanceId}` SETEX 20s，每 7s 心跳续期；run key 的 owner 不存活时视为未运行（懒清理） |
| 事件流 | 执行实例 `LPUSH agentloop:events:{sessionId}`（LTRIM 5000、EXPIRE 1h）+ `PUBLISH agentloop:ch:events:{sessionId}` |
| 事件订阅 | 任意实例 `PSUBSCRIBE agentloop:ch:events:*`，转发给本实例的 SSE 订阅者（发布者自身忽略自己的消息） |
| cancel | `PUBLISH agentloop:ch:cancel:{sessionId}`，owner 实例订阅后本地 abort |
| frontend tool /respond | `PUBLISH agentloop:ch:respond:{sessionId}`，owner 实例本地 `settleFrontendRequest`（pending Map 保持进程内，由 owner 消费） |
| 结束清理 | run settle → `DEL agentloop:run:{sessionId}`（status=false）；事件 buffer 保留 1h 供迟到的 re-attach 回放 |

## 3. 路由改动（`routes/agent-loop.ts`）

- `/status`：本地 Map 命中 → 现状；否则查 Redis run key + owner email 校验；
- `/events`：本地有 run → 现状（内存 buffer 回放 + 实时）；本地无但有 Redis run →
  `LRANGE` 回放 buffer 后 `PSUBSCRIBE` channel 实时转发，收到终态事件后关闭流；
  两处都没有 → open 后立即关闭（与现状一致）；
- `/cancel`：本地 run → 现状 abort；否则经 Redis 通知 owner；
- `/respond`：本地 pending 未命中 → `PUBLISH ch:respond`（owner 结算）。

## 4. `manager.ts` 改动

- `startRun`：`bus.registerRun(...)`；`emit` 内追加 `void bus.publishEvent(...)`（失败仅打日志，
  不影响 loop）；promise settle → `bus.settleRun` + 退订 cancel/respond channel；
- owner 实例订阅本会话的 cancel/respond channel；
- `sessionOwners` 内存 Map 语义不变（跨实例时 `verifySessionAccess` 回退放行，DB 层
  `assertAgentLoopSessionAccess` 逐请求校验归属，安全性不受影响）。

## 5. 配置与部署

- `.env`：`REDIS_URL=`（空 = 关闭 bus，回退进程内实现，启动不依赖 Redis）；
- `docker-compose.yml` 增加 `redis:7-alpine` 服务（仅 compose 内网络，不发布宿主机端口），
  app 容器注入 `REDIS_URL=redis://redis:6379`；
- `ioredis` 依赖（enterprise-chat/server）。

## 6. 失败语义

- **Redis 不可达**：所有 publish/registry 操作 catch 降级——run 仍能本地执行与落库，仅跨实例
  能力退化（等同旧单实例行为）；启动不阻塞、不 crash；
- **owner 实例死亡**：alive key 过期 → `/status` 返回 false → 客户端 restore DB。注意：此时
  无人执行 finalize，DB 中该 run 的 in-flight 工具行保持 `running`（无 heartbeat 清算），
  文档标注为已知限制；
- **事件 buffer 溢出**：LTRIM 5000 条，回放窗口远大于单 run 事件量。

## 7. 客户端影响

无协议改动。`/status` 内部 await Redis（对外 JSON 不变）。

## 8. 测试计划

- 回归：`REDIS_URL` 为空时全链路行为与现状一致（现有 `manager.test.ts` 通过）；
- 集成：本机起两个 enterprise 实例（3000/3001，共享 Postgres + Redis）→
  A 发 run、B 查 status、B 订阅 events（回放+实时）、B cancel、B /respond。

## 9. 非目标（本期不做）

- trace 落盘外置（默认关闭；开启时仍本地盘，单实例限制）；
- 会话列表查询缓存（Postgres 索引足够）；
- desk 桌面端任何改动；
- 跨实例 finalize（owner 死亡时 in-flight 工具行保持 running，见 §6）。
