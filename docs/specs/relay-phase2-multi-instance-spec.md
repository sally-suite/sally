# Relay Phase 2：多实例支持（Redis 注册表 + 跨进程帧总线）规格

背景：docs/移动端应用技术方案.md 第 12.2 节。Phase 1 的 DeviceRegistry 与 pending 均为进程内内存，
PM2 cluster 多实例会导致 exec 随机 409、设备列表漂移、流式断帧。本规格落地多实例能力。

## 决策

1. **开关沿用 `REDIS_URL`**（与 agent-loop run-bus 相同约定）：未设置 = Phase 1 单进程行为，
   零退化；设置 = 多实例模式。不引入新环境变量。
2. **注册表拆成两层**：
   - presence（可序列化元数据，跨进程可见）：deviceId → { userId, email, deviceName, platform,
     connectedAt, instanceId }，存 Redis `relay:device:{deviceId}`，TTL 90s，由 30s 心跳续期；
     进程崩溃后 key 自然过期 → 设备判离线，无需清理任务。
   - socket（本地 WS 对象）：只留在持有连接的进程内存里，不进注册表。
   `DeviceRegistry` 接口改为**异步、仅 presence 语义**（register/unregister/get/onlineDeviceIds/
   onlineCount 全部 async、返回 DevicePresence），InMemory 与 Redis 两个实现，调用方无感。
3. **跨进程转发走 Redis pub/sub**（relay/bus.ts），消息均为小 JSON（大 body 走 base64 帧，
   与现有协议一致；文件字节仍走云中转不经 relay）：
   - 命令通道 `relay:cmd`：调用进程 PUBLISH { targetInstanceId, frame }；各进程 SUBSCRIBE，
     仅处理 targetInstanceId == 自己的消息，写入本地 socket。
   - 响应通道 `relay:resp:{reqId}`：持有 socket 的进程把响应帧 PUBLISH 到该 reqId 通道；
     调用进程在 forwardRequest 时 SUBSCRIBE，帧到达后喂给现有 handleResponseFrame 状态机，
     协议语义（status→header→data*→end|error）与 pending/settle/retire 逻辑完全复用。
   - 本地快速路径：目标设备 instanceId == 自己 → 直接走 Phase 1 的 socket.send + 本地帧回调，
     不经 Redis（单实例时全部走此路径，行为与 Phase 1 完全一致）。
4. **exec 语义**：调用进程先查 presence；不存在 → 409 DEVICE_OFFLINE；存在且异进程 → 发命令帧 +
   订阅响应通道；命令通道无人应答（持有进程刚崩溃）→ 沿用 HEADER_TIMEOUT_MS 504。
5. **设备列表在线状态**：routes `/devices` 改 async `registry.onlineDeviceIds(userId)`；
   Redis 实现用 `relay:user:{userId}` SET（SADD/SREM 与 device key 同生命周期，读时以
   `relay:device:{id}` EXISTS 兜底剔除僵尸成员）。
6. **独立 relay-gateway 进程入口**（src/relay-gateway.ts，可选部署形态）：只挂 WS 升级 +
   bus + DB（设备注册行需要），不起业务 API；pm2 拓扑 = 业务 N 实例 + 网关 1+ 实例，全部
   共享同一 REDIS_URL。业务实例本身也能接受 WS（不强制分离）。
7. **不做**：离线排队投递、对象存储直传（Phase 3）；WS 前置负载均衡已有 nginx，无需改动
   （cluster 下 WS 落哪个进程都行，presence 全局可见）。

## 验收

- REDIS_URL 未设：现有单进程 dev 环境回归（设备注册/列表/exec/SSE 流式/transit）行为与 Phase 1 一致。
- REDIS_URL 已设 + pm2 业务实例 ×2：
  - 桌面端 WS 连到实例 A，exec REST 打到实例 B → 正常返回，SSE 帧完整按序；
  - 设备列表在两个实例上返回一致；
  - kill 持有 WS 的实例 → presence TTL 过期后设备判离线，无僵尸在线。
- enterprise-chat/server tsc 0 新增错误。

## 验收记录（2026-11-27 实测通过）

真实双进程 + 临时 Redis 取证，四项全绿：

1. **基础件集成**（`npm run test:relay:multi`）：presence 注册/查询/归属、TTL 90s 与 touch 续期、
   unregister 实例保护、onlineDeviceIds 僵尸成员剔除、bus 命令通道按 targetInstanceId 过滤、
   响应通道帧序保持 + release 后停收 —— 11 项断言 11 通过 / 0 失败。
2. **跨进程 exec / SSE**（实例 A:3010 持连接，exec 打实例 B:3011）：Redis 出现
   `relay:device:fake-multi-1`；B 上 `/devices` 显示 online:true；B 上 buffer exec 返回
   `{"echoPath":"/api/ping","from":"fake-multi-1"}`；stream exec 依序返回 data 1/2/3。
3. **持有进程死亡判离线**：kill A 后 presence 未过期时调用方按设计走 header 超时；
   TTL 过期后 `relay:device:*` 键消失、exec 快速 409 DEVICE_OFFLINE、设备列表 online:false。
4. **REDIS_URL 未设零退化**（dev:3000 新代码回归）：真实桌面设备经 InMemory 注册表重连
   online:true；对 `/api/settings`、`/health`、`/`、`/api/user` exec 全部 http=200。
5. **tsc**：`src/relay/*`、`src/routes/relay.ts`、`src/relay-gateway.ts` 零错误；其余报错均为
   agent-loop / skillhub / project-access 等存量无关文件。`npm run build:bundle` 产出
   `dist/relay-gateway-bundle.js` 与 wrapper `dist/relay-gateway.js` 正常。

关键教训：Redis `EXISTS k1 k2 ...` 返回**存在键的总数**（单个整数），不是逐键布尔数组；
`onlineDeviceIds` 兜底剔除僵尸成员须 `Promise.all(ids.map(id => exists(deviceKey(id))))` 逐键查。
