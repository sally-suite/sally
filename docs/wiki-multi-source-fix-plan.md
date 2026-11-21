# Wiki 多 Source 路由问题修复方案

> 日期：2026-11-20　状态：已实施（2026-11-21，见 §8 实施记录）
> 范围：`packages/chat-list`（desk / enterprise 共用客户端）、`desk-chat/server`、`enterprise-chat/server`
> 背景：desk 客户端支持本地项目 + 多个企业 source 项目（`project.backend` + `project.sourceId`），项目 id 在不同服务器之间会重复；Wiki 相关接口目前只依赖「当前 active scope」路由，部分链路没有绑定来源。

## 1. 问题清单

| # | 级别 | 问题 | 关键位置 |
|---|------|------|----------|
| 1 | P0 | ingest job 的轮询/取消没有绑定发起时的来源；切换项目或 source 后会打到错误服务器（404 / 取消无效） | `service/wiki.ts` 的 `wikiJobStatus` / `wikiCancel`；`wiki-tab.tsx` 的 `startPolling` / `handleCancelBuild` / unmount cleanup |
| 2 | P0 | `provider/model` 跨源不匹配：请求在项目所属服务器执行，但模型标识可能来自本地或另一个 source | `wiki-tab.tsx` 调用 `/wiki/ingest`、`/ingest-all`、`/lint`、`/synthesis` |
| 3 | P1 | 服务端不校验请求来源，`projectId` 在不同 source 可重名；一旦 scope 切换竞态发生，可能操作到本机同 id 项目 | `desk-chat/server/src/routes/wiki.ts` 的 `resolveProjectRoot` |
| 4 | P1 | job 查询/取消路由无归属校验；内存队列无 TTL 清理 | 两端 `/wiki/job/:jobId`、`/wiki/cancel`、`services/wiki/job-queue.ts` |
| 5 | P1 | Agent wiki 工具仍按旧「回调式」签名调用 `wikiIngest`，与当前 job 队列版服务端不兼容 | `tools/common/wiki/index.ts` |

## 2. 设计原则

1. **Writes/reads 以项目身份路由，不以可变全局状态路由**：凡是有异步生命周期（job）或跨请求延续的操作，必须显式携带来源信息，而不是在调用时读取 `activeScope`。
2. **来源信息只作为「路由校验」而非「任意中转」**：请求打到 A 服务器就只能在 A 上执行；A 发现请求标记的是 B 时直接拒绝，不做反向代理，避免 SSRF / 越权。
3. **模型参数必须属于执行服务器**：服务端在创建 job 前校验 `provider/model` 是否存在于自身模型目录，不存在则快速失败（或回退到该服务器默认模型）。
4. **兼容性**：客户端与服务端可能分批发布，新增字段全部可选；旧客户端行为保持现状（回退到 active scope），新服务端优先使用显式来源。

## 3. 方案细节

### 3.1 统一的「项目作用域」描述

前端已有 `BackendScope`（`service/backend-scope.ts`），补充一个可直接放进请求体的来源描述：

```ts
// types/api/user.ts 或 service/backend-scope.ts
export interface ProjectSourceRef {
  projectId: number;
  backend?: 'local' | 'remote';
  sourceId?: string;   // 企业 source id；本地项目为空
}
```

新增执行辅助函数（内存中临时切换 scope，仅覆盖一次请求）：

```ts
// service/backend-scope.ts
export async function withProjectScope<T>(ref: Pick<ProjectSourceRef, 'backend' | 'sourceId'>, fn: () => Promise<T>): Promise<T> {
  if (ref.sourceId) return withSourceScope(ref.sourceId, fn);
  if (ref.backend === 'remote') return withRemoteScope(fn); // 兼容未同步 sources 的默认企业源
  return withLocalScope(fn);
}
```

> 注意：`withSourceScope` 在 source 未连接时会抛错。轮询/取消场景需要捕获并停止轮询，不弹全局错误（沿用当前 `hideErrorAlert` 语义）。

### 3.2 Job 句柄：把来源和 jobId 一起记住

`service/wiki.ts` 的 ingest 返回值从 `string` 升级为句柄（保留旧函数签名做兼容）：

```ts
export interface WikiJobHandle {
  jobId: string;
  projectKey: string;            // `${backend}:${sourceId ?? ''}:${projectId}`
  backend?: 'local' | 'remote';
  sourceId?: string;
  projectId: number;
}

export async function wikiIngest(projectId: number, filePaths: string[], provider?: string, model?: string): Promise<WikiJobHandle>;
export async function wikiIngestAll(projectId: number, provider?: string, model?: string): Promise<WikiJobHandle>;

export async function wikiJobStatus(job: WikiJobHandle | string): Promise<JobState | null>;
export async function wikiCancel(job: WikiJobHandle | string): Promise<void>;
```

`wikiJobStatus` / `wikiCancel` 内部：

```ts
const handle = typeof job === 'string' ? null : job;
const run = () => http.get(`/api/wiki/job/${encodeURIComponent(jobId)}`, { hideErrorAlert: true });
return handle ? withProjectScope(handle, run) : run(); // 旧调用保持 active scope
```

### 3.3 `wiki-tab` 生命周期调整

当前状态：

- `wikiJobIdRef` 只存 `jobId`；
- `startPolling(jobId)` 每 2s 用**当时的** active scope 轮询；
- 组件卸载时直接 `wikiCancel(jobId)`。

调整后：

1. `wikiJobRef: useRef<WikiJobHandle | null>`。
2. `handleIngest` / `handleStartBuildAll` 拿到句柄后记录，并按句柄轮询。
3. **项目切换**（`projectKey` 变化）：
   - 立即 `stopPolling()`；
   - 用旧句柄（固定来源）发起 `wikiCancel`，避免远端任务继续消耗模型额度；
   - 清空 `building/progress` 状态；
   - 重新 `loadWikiList()`。
   - 备选方案（后续增强）：后台继续轮询并在完成后刷新，但需要持久化 job 句柄，本期不做。
4. **组件卸载**：使用当前 ref 中的句柄取消，杜绝发往新 scope。
5. 轮询失败（`null`）时如果句柄来源为 remote，保留错误日志但不再提示全局错误，行为与现状一致。

### 3.4 请求体补充来源与模型校验

所有 Wiki 请求统一携带（可选字段）：

```json
{
  "projectId": 3,
  "sourceId": "ent-2",
  "backend": "remote",
  "provider": "openai",
  "model": "gpt-4o-mini"
}
```

前端在 `service/wiki.ts` 中从当前 `currentProject` 生成 `ProjectSourceRef` 并放入 body（`service` 层通过参数传入，避免依赖 localStorage 读取时序）。

服务端改动（两端同构）：

1. **来源校验**（P1）
   - desk：`backend === 'remote'` 或带 `sourceId` → 返回 `400 {"message":"Remote project must be requested on its own server"}`，绝不落到本地同 id 项目。
   - enterprise：若配置了自身 source 标识（后续可通过环境变量/启动参数写入 `constants`），显式来源不一致时拒绝；未配置时至少要求 `email` 存在。
   - 校验点放在 `resolveProjectRoot` 之前，避免先访问沙箱。
2. **模型校验**（P0）
   - 在 `/ingest`、`/ingest-all` 创建 job 之前，检查 `provider/model` 是否在服务端模型目录中；不存在则：
     - 若请求带 `sourceId` 且该 source 不是本机 → 400，提示切换到项目所属服务器的模型；
     - 否则使用服务端默认模型并返回 warning 字段（前端 toast 提示）。
   - `/lint`、`/synthesis` 同步校验，避免同步接口跑到一半失败。
3. **job 归属**（P1）
   - `wikiJobQueue.create(jobId, ownerEmail)`，`getStatus/cancel(jobId, ownerEmail)`；
   - `/job/:jobId`、`/cancel` 补充 `request.userEmail` 校验，owner 不匹配返回 404（不泄露任务存在性）；
   - 兼容：旧任务（无 owner）仅允许创建者会话内查询，或保留 5 分钟过渡期。

### 3.5 Job 队列生命周期

`MemoryJobQueue` 增加：

- `createdAt` / `updatedAt`；
- 终态（completed / failed / cancelled）后保留 `JOB_TTL_MS`（建议 30 分钟）再自动删除；
- 在 `getStatus` / `create` 时惰性清理过期任务，避免引入额外定时器；
- 保留 `remove()` 供 `wikiRemove` 等场景主动清理。

多实例说明：当前队列为进程内内存实现，企业集群下 `POST /ingest` 与 `GET /job` 可能落到不同实例。本期处理：

- 单实例部署（默认）无需改动；
- 多实例部署要求 sticky session（按用户 / jobId 粘性），并在文档中标注；
- 后续可替换为 Redis 实现（接口已抽象）。

### 3.6 Agent wiki 工具修复

`tools/common/wiki/index.ts` 当前调用：

```ts
await wikiIngest(projectId, allFiles, onProgress, provider, model);
```

与服务端 job 化后的 `wikiIngest(projectId, filePaths, provider?, model?)` 不兼容。处理方式：

1. 在 `service/wiki.ts` 增加进度版封装（内部创建 job + 轮询 + 回调）：

```ts
export async function wikiIngestWithProgress(
  projectId: number,
  filePaths: string[],
  onProgress: (state: JobState) => void,
  provider?: string,
  model?: string,
): Promise<JobState>;
```

2. 工具改为调用 `wikiIngestWithProgress`，句柄同样记录来源（`context.currentProject`），轮询期间项目切换按 3.3 的策略取消。
3. 若本期只做最小修复，可先改为「启动 job + 轮询直到终态」，不展示逐事件进度；后续再补 UI 进度。

## 4. 改动文件清单

| 模块 | 文件 | 改动 |
|------|------|------|
| 客户端 | `packages/chat-list/service/backend-scope.ts` | 新增 `withProjectScope` |
| 客户端 | `packages/chat-list/service/wiki.ts` | `WikiJobHandle`、job 轮询/取消按来源固定、`wikiIngestWithProgress` |
| 客户端 | `packages/chat-list/components/file-list-viewer/wiki-tab.tsx` | 句柄 ref、项目切换取消、卸载取消、进度归属 |
| 客户端 | `packages/chat-list/tools/common/wiki/index.ts` | 改用 job + 进度封装 |
| desk 服务端 | `desk-chat/server/src/routes/wiki.ts` | 来源校验、模型校验、job 鉴权 |
| desk 服务端 | `desk-chat/server/src/services/wiki/job-queue.ts` | owner + TTL |
| 企业服务端 | `enterprise-chat/server/src/routes/wiki.ts` | 来源校验、模型校验、job 鉴权 |
| 企业服务端 | `enterprise-chat/server/src/services/wiki/job-queue.ts` | owner + TTL |

## 5. 实施顺序

| 阶段 | 内容 | 验收 |
|------|------|------|
| P0-a | `withProjectScope` + `WikiJobHandle` + `wiki-tab` 句柄化 | 构建中切换项目：请求仍打到原服务器，取消生效，无 404 噪声 |
| P0-b | 服务端模型校验 + 请求体带来源 | 云端项目选本地模型：创建 job 前明确报错/回退，不产生半成品 |
| P0-c | Agent 工具签名修复 | `wiki ingest` 工具可正常摄入并显示进度/结果 |
| P1-a | 服务端来源校验 + job 鉴权 + TTL | 伪造 `sourceId` 被拒；他人 job 查询/取消返回 404；任务终态 30 分钟后清理 |
| P2 | 多实例队列（Redis）/ 后台任务持久化 | 集群下任意实例可查询 job（可选） |

## 6. 测试计划

**自动化**

- `backend-scope`：`withProjectScope` 在 local / remote（带 sourceId）/ remote（无 sourceId）下分别落到正确 scope，异常时恢复原 scope。
- `job-queue`：owner 校验、TTL 惰性清理、取消后终态。
- `wiki` 路由：`sourceId/backend` 不匹配时拒绝；非法 `provider/model` 在创建 job 前返回错误。

**手工矩阵**

1. 本地项目 ingest（基线，不回归）。
2. 云端项目 ingest，且本地存在相同 `projectId`：数据只写入云端。
3. 在 source A 开始 ingest → 切到本地 → 再切到 source B：轮询/取消始终作用于 A；A 任务被正确取消。
4. 两个企业 source 下同名项目（同 id）：分别 ingest，互不串数据。
5. Agent `wiki ingest`：进度正常、完成后可 `wiki list` 读到内容。
6. 兼容性：旧客户端（不带 `sourceId`）访问新服务端仍可用；新客户端访问旧服务端可正常 ingest（字段被忽略）。

## 7. 风险与备注

- **取消时机**：切换项目即取消会丢失未完成进度；产品侧确认可接受。若需要「后台继续」，需持久化 job 句柄（localStorage/IndexedDB）并允许跨项目订阅，列入 P2。
- **模型回退**：静默回退可能让用户误以为使用了所选模型；必须在 UI 提示实际使用的模型。
- **企业来源标识**：enterprise 服务器当前没有稳定的「自身 source id」概念。P1 先做 desk 侧强校验与 job 鉴权；enterprise 侧来源标识可作为后续配置项补充。
- **日志**：`[wiki:route]` / `[wiki:job]` 现有日志保留，新增 `scope` 字段便于排查多 source 问题。

## 8. 实施记录（2026-11-21）

P0-a / P0-b / P0-c / P1-a 已全部落地，P2 未动。与原方案的差异：

1. **生命周期策略变更（超出原计划）**：切换项目不再取消 job，改为「暂停轮询 + 后台继续执行 + 切回恢复」（§3.3 的备选方案提前实现）。句柄按项目记忆并持久化到 localStorage（`wiki_job_handles`），页面刷新后切回项目仍可恢复状态查看；组件卸载不再取消。代价：切走后任务继续消耗模型额度，只能通过 UI 取消按钮停止。
2. **轮询 null 语义修正**：单次查询失败不再当作构建完成；连续 5 次失败才判定 job 消失（TTL / 服务重启 / source 断连），此时清理句柄并刷新列表，不触发 `onWikiFilesChanged`。
3. **模型校验按两端分叉**（§3.4 第 2 条的修订）：desk 端条件为「本地 `getModelConfig` 有 apiKey **或** 存在企业会话」（后者返回 `warning` 并随响应带回，前端 toast 提示）；enterprise 端自身就是执行方，要求本地注册表中存在该模型，否则 400。`provider === 'sally'` 两端均跳过校验。
4. **desk 来源校验提前实施**：原属 P1 的「remote 标记请求拒绝」以 `preHandler` 钩子应用于全部 wiki 路由；enterprise 端因无自身 source 标识暂不加来源校验（仅 job 鉴权）。
5. **Agent 工具修复发现签名错位更严重**：原调用把 onProgress 传进 `provider` 形参、provider 传进 `model` 形参，provider 被序列化丢弃。已改用 `wikiIngestWithProgress` 并传入来源 ref。
6. **未实施**：读接口（search/read/related/add-note）不带来源字段（单次请求依赖基础库路由即可）；多实例 Redis 队列（P2）。

7. **per-request scope（后续补充，2026-11-21）**：实测发现 job 轮询经 `withProjectScope` 全局切换 scope 时，每次轮询触发两次 `backend_scope_changed` 事件，导致模型选择器等监听方反复请求 `get_models`。已改为：`backend-scope.ts` 提供 `resolveScopeForSourceRef(ref)`（纯解析、抛错不回退），`request.desk.ts` 支持 `useScope` 请求级覆盖；`wikiJobStatus` / `wikiCancel` 随请求携带 scope，完全不读不改全局 active scope，事件风暴与并发竞态一并消除。`withProjectScope` 已移除。

验证：desk / enterprise 服务端 `tsc --noEmit` 通过（enterprise 存量错误与本次无关）；chat-list 项目 `tsc --noEmit` 通过。基础路径（创建 / 查询）手工回归正常；多 source 矩阵（同 id 冲突、A 构建切走再切回、Agent 工具）建议按 §6 继续覆盖。
