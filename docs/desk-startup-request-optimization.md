# 桌面端启动/刷新请求风暴优化方案

## 1. 背景与现象

桌面端（desk 构建）刷新或冷启动时，开发者工具 Network 中常见：

- 多次 `POST /api/project/get_projects`（本机 1 次 + **每个已连接企业源 1 次**）
- 多次 `POST /api/models/get_models`（每次服务端会聚合：本地 DB + Sally + **每个企业源并行拉取**）

体感影响：

- 输入框上方 **本地 / 云端** Tab 出现偏晚（原先强依赖 `UserContext.checkUserState` 结束）
- 项目下拉旁 **Loading** 持续较久（`projectsLoading` 与串行/并行 HTTP 排队）
- 本机 desk-chat 线程被占满，连带拖慢 `fetchRemoteSessionState` 等同源请求

`chat-render/index.tsx` 仅渲染壳；真实链路与 composer 相关：

| 模块 | 路径 | 职责 |
|------|------|------|
| 输入框顶栏 Tab | `composer-context-bar/index.desk.tsx` | `connectedToCloud` 决定是否展示本地+云端 |
| 项目合并加载 | `hook/useProject.desk.ts` | 本地 + 各 `ent:*` 源 `get_projects` |
| 模型选择器 | `model-select/selector.desk.tsx` | `get_models`（`useLocalScope: true`） |
| 服务端聚合 | `desk-chat/server/src/routes/models.ts` | 一次 `get_models` → N 路企业 HTTP |
| 用户态 | `store/userContext.desk.tsx` | `checkUserState` → 同步 session → `setRemoteSources` |

---

## 2. 根因归纳

### 2.1 `get_projects`：单次就贵，触发次数还多

`useProject.desk` 单次 `loadProjects` 成本：

```text
1 × withLocalScope(get_projects)
+ M × withSourceScope(sourceId, get_projects)   // M = active 企业源数量
```

历史上启动窗口内可能连续触发 4～5 次 `loadProjects`（mount、`remote_sources_changed`、`userLoading` 结束、`remoteAuthed` 变化、`chatContext` 的 `isAuthenticated` 等），请求量约为 **(4～5) × (1 + M)**。

### 2.2 `get_models`：前端重复 + 服务端重聚合

- 前端：`selector.desk` 的 `init()` 曾因 `useEffect` 依赖 `model`，`setModel` 后再次 `init()` → **同一登录周期内两轮 get_models**。
- 服务端：每收到一次 `POST /get_models` 即 `Promise.all` 拉所有企业源，无跨请求缓存。

### 2.3 UI：Tab 显示与请求无关、但与用户态强绑定

云端 Tab 原先：`connectedToCloud = !!user?.isRemoteAuthenticated`，必须等 `checkUserState` 异步结束；本地 token 已在 `localStorage` 时仍可先展示 Tab（ optimistic ）。

---

## 3. 已落地改动（2026-03 基线）

| 项 | 说明 |
|----|------|
| Tab 首屏 | `user?.isRemoteAuthenticated ?? isRemoteAuthenticated()` |
| 合并 `loadProjects` | 80ms debounce + 合并 `userLoading` / `remoteAuthed` 副作用 |
| 避免双通道首拉 | 桌面 `PROJECT_LIST_LOAD_ON_CHAT_AUTH = false`，由 `useProject.desk` 自举 |
| 模型 init | 仅随 `isAuthenticated` 初始化一次，去掉对 `model` 的 effect 依赖 |

**预期效果**：启动期 `get_projects` 批次数明显下降；Tab 更快出现。

---

## 4. 产品假设与取舍（当前）

- **典型场景**：未连企业、或 **只连 1 家** 企业，偶尔 2 家；**不会**一次向多家企业派发任务。
- **不要求**：多企业懒加载、按源分组扩容、跨企业任务编排等产品能力。
- **目标**：在现有「本地 +（至多 1～2 次）云端 `get_projects`」模型上，把 **重复触发合并掉**，必要时对只读接口做 **短 TTL / in-flight 去重**。
- **量级**：单次 `loadProjects` ≈ **1（本地）+ 0～2（企业）** 条 HTTP，可接受；要压的是 **刷新时连打 3～5 次 loadProjects**，不是把 M 做到 0。

---

## 4.1 优先做的减法（单企业够用）

| 优先级 | 动作 | 说明 |
|--------|------|------|
| P0 | 合并 `loadProjects` 触发 | 已做 debounce + 去掉 ChatProvider 双拉；避免切 Tab、重复 mount 再拉 |
| P0 | `get_models` / `get_projects` **in-flight 合并** | ✅ `read-only-request-cache.desk.ts` + `request.desk.ts`（TTL 5s / 15s） |
| P1 | 切本地/云端 Tab **不自动** `loadProjects` | 列表已在 context 里共享，仅建删项目 / 登出企业后 `force` 刷新 |
| P1 | 未连企业时服务端 `get_models` **不穿透** 企业 | `desk-chat` 无 active 企业源则只返本地（可选小改） |
| P2 | 按源懒加载 | **暂不投入**；等企业数量成为真实痛点再做 |

### 4.2 模型列表

首屏 **一次** `init` 拉模型（已修重复 init）；用户点刷新 / 改模型配置 / 企业登录登出再拉。单企业时聚合成本 = 本地 + 1 家企业，可接受。

---

## 5. 接口层：时间窗内去重 / 缓存（你问的方案）

### 5.1 两种模式（建议同时支持）

| 模式 | 英文常称 | 作用 | 典型 TTL |
|------|----------|------|----------|
| **飞行中合并** | In-flight dedup / singleflight | 同一 **cache key** 在 **尚未 resolve** 时，后续调用 **共享同一个 Promise**，不发起新 HTTP | 至首请求结束 |
| **短结果缓存** | TTL / stale-while-revalidate | 上一请求 **已成功** 且未过 TTL，直接 `Promise.resolve(缓存副本)`；可选后台 refresh | 2～30s（按接口） |

二者可叠在同一层：

```text
请求 → 命中 TTL 缓存？ → 是 → 返回副本
     → 否 → 有 in-flight Promise？ → 是 → 返回同一 Promise
     → 否 → 发起 HTTP → 写入 in-flight → 完成后写入 TTL 缓存并清除 in-flight
```

### 5.2 缓存 Key 设计（必须含作用域）

仅 `(method, path)` 不够。桌面端至少：

```text
key = `${scopeKind}:${scopeBaseUrl || 'local'}:${sourceId || ''}:${method}:${normalizedPath}:${stableBodyHash}`
```

| 字段 | 原因 |
|------|------|
| `scopeKind` / `baseUrl` / `sourceId` | `withLocalScope` / `withSourceScope` 打到不同 origin |
| `stableBodyHash` | `get_models` 的 `version` 等 body 变化应视为不同请求 |
| 登录态 | `token` 指纹（如 userId 或 token 前 8 字）避免换账号读旧缓存 |

**不宜缓存**：`agent-loop`、写操作（POST 非幂等）、relay `exec`、带 `Authorization` 且响应因用户而异的接口。

**建议默认白名单（桌面只读、高扇出）**：

- `POST /api/project/get_projects`
- `POST /api/models/get_models`
- `GET /api/sources`（若有）
- `GET /api/auth/enterprise/state`（可选，TTL 极短 1～2s）

### 5.3 前端落点（推荐）

**位置**：`packages/chat-list/utils/request.desk.ts` 的 `prepareConfig` / 实际 `fetch` 前，或薄封装 `packages/chat-list/utils/request-cache.ts` 供 `api.ts` 只读接口使用。

**伪代码**：

```typescript
interface CacheEntry<T> {
  expiresAt: number;
  data?: T;
  inflight?: Promise<T>;
}

const store = new Map<string, CacheEntry<unknown>>();

export function cachedFetch<T>(
  key: string,
  ttlMs: number,
  factory: () => Promise<T>,
  options?: { force?: boolean },
): Promise<T> {
  const now = Date.now();
  const entry = store.get(key);
  if (!options?.force && entry?.data !== undefined && entry.expiresAt > now) {
    return Promise.resolve(structuredClone(entry.data) as T); // 或浅拷贝按需
  }
  if (entry?.inflight) return entry.inflight as Promise<T>;

  const inflight = factory().then(
    (data) => {
      store.set(key, { expiresAt: now + ttlMs, data });
      return data;
    },
    (err) => {
      store.delete(key); // 失败不入 TTL，避免缓存错误
      throw err;
    },
  );
  store.set(key, { expiresAt: 0, inflight });
  return inflight;
}
```

**失效（invalidate）**：

| 事件 | 动作 |
|------|------|
| `remote_sources_changed` | 清空所有 `get_projects` / `get_models` 相关 key |
| `backend_scope_changed` | 不删全局缓存（scope 已在 key 里）；或按需删 |
| 企业登录/登出 | `clearAllSourceTokens` 同级调用 `requestCache.clear()` |
| 创建/删除/重命名项目 | `invalidatePrefix('POST:/api/project/')` |

**与 `loadProjects` 的关系**：debounce 减 **调度次数**；`cachedFetch` 减 **HTTP 次数**。两者互补。

### 5.4 服务端落点（desk-chat，可选 P1）

**位置**：

- `desk-chat/server/src/routes/models.ts` → `POST /get_models`
- `desk-chat/server/src/routes/project.ts` → `POST /get_projects`（仅本地段；企业段仍由 desk 转发）

**模式**：

- **进程内 Map + TTL**（单实例桌面够用）
- Key：`userEmail + sourcesRevision + bodyHash`；`sourcesRevision` 在 `model_sources` 变更时 bump

**注意**：多企业源聚合结果变码后，TTL 内可能略陈旧；可接受用于 **启动 5～10s** 窗口，用户主动「刷新」带 `Cache-Control: no-cache` 或 query `?fresh=1` 绕过。

### 5.5 与 enterprise-chat 的关系

企业服 `get_projects` / `get_models` 若也要防重，可用同样 **singleflight + 短 TTL**（Redis 可选：key `relay:cache:...`）。桌面端优先做 **本机 desk 出口** 缓存即可，因聚合与扇出主要发生在 desk。

---

## 6. 推荐 TTL（起步值，可配置）

| 接口 | in-flight 合并 | TTL 缓存 | 说明 |
|------|----------------|----------|------|
| `get_projects`（单次 scope） | 始终 | 3～5s | 列表变动不频繁；创建项目后主动 invalidate |
| `get_models` | 始终 | 10～30s | 模型配置变更少；设置里改模型后 invalidate |
| `enterprise/state` | 2s | 1～2s | 仅挡住启动连击 |

---

## 7. 实施顺序建议（单企业场景）

```mermaid
flowchart LR
  A[已做: debounce + Tab + init 一次] --> B[P0: in-flight 去重两接口]
  B --> C[P1: 去掉 Tab 切换误拉]
  C --> D[P1: 无企业时 models 不穿透]
```

1. **P0**：`request-cache.ts` 仅白名单 `get_projects` / `get_models` + 登出/建项目 invalidate  
2. **P1**：composer 切云端 Tab 不触发 `loadProjects`  
3. **P1**（可选）：`models.ts` 无企业源时跳过 `fetchEnterpriseSourceModels`  
4. **不排期**：多企业懒加载、跨企业派发  

---

## 8. 验收指标（建议）

| 指标 | 优化前（典型） | 目标 |
|------|----------------|------|
| 刷新后 3s 内 `get_projects` 次数 | ~4×(1+M) | ≤ 1+M（懒加载后未点云端则 ≤1） |
| 刷新后 3s 内 `get_models` 次数 | 2～3 | 1 |
| 云端 Tab 首次可见 | `checkUserState` 完成后 | token 存在时 **首帧/次帧** |
| `projectsLoading` 连续为 true | 与最慢一批请求挂钩 | 首屏仅本地列表时 < 500ms |

---

## 9. 风险与边界

- **陈旧数据**：TTL 内新建项目/新加模型可能不出现在列表 —— 写操作后必须 invalidate；创建项目对话框 `onCreated` 已会 `loadProjects`，应 `force: true` 或清缓存。  
- **换账号**：key 必须含账号指纹，登出清 cache。  
- **relay / 流式**：禁止缓存，避免 agent-loop/SSE 被错误合并。  
- **测试**：单测覆盖「并发 10 次 get_projects 仅 1 次 fetch」「TTL 内返回副本」「logout 清缓存」。

---

## 10. 小结

- **可以**在接口层做「时间窗内重复请求返回缓存数据或共享 Promise」：业界分别对应 **TTL 结果缓存** 与 **in-flight singleflight**；建议 **两层都做**，且 cache key 含 **backend scope / sourceId / 用户**。  
- 启动慢是 **触发次数 × 每源扇出** 叠加；已减触发次数，下一步用 **懒加载 + request 缓存 +（可选）服务端聚合 TTL** 把单次成本也压住。  

如需落地代码，建议第一步：新增 `request-cache.ts` 并在 `userApi.getProjects` / `gptApi.getModels` 的 desk 变体或 `api.ts` 生成层挂白名单钩子（改动面小、易回滚）。