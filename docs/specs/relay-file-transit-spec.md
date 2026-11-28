---
name: Relay 文件云中转（transit）实施规格
overview: 文件内容不经中继 WS，改走企业服 HTTPS 中转：手机/企业端 Web 触发 → 企业服下发小 JSON 指令（经现有 exec 通道）→ 桌面端读本地文件并以 HTTPS multipart 上传企业服 → 调用方拿 downloadUrl 直接下载。
status: approved-pending
related: docs/移动端应用技术方案.md 第 6.5 节
---

# Relay 文件云中转（transit）实施规格

## 1. 目标与边界

- 中继 WS 只承载控制面（API/SSE/小 JSON）；**文件字节全部走企业服 HTTPS 中转**，消除 base64 膨胀（+33%）与无背压内存堆积。
- 本期落地：**文件下载**走 transit（file-list-viewer 下载按钮）；阈值内小文本预览仍走 exec `/api/file/read`（现状保留）；`<img>`/iframe 预览接入 transit 为后续任务，不在本期。
- 临时文件不落库（无新表），磁盘暂存 + TTL 1 小时自动清理。

## 2. 数据流

```text
调用方（手机/企业端 Web）
  POST /api/relay/device/:deviceId/transit  {projectId, filePath}     （企业服，JWT）
  → 企业服生成 transitId，forwardRequest（buffer 模式，headerTimeoutMs=120s）下发
    WS 帧：POST /api/file/upload-transit  {transitId, projectId, filePath}
  → 桌面端回环路由：解析项目文件（路径穿越防护）→ 读文件（≤50MB）
    → HTTPS multipart 上传 {企业源baseUrl}/api/relay/transit/upload?transitId=...
      （Authorization: Bearer <sources.ts 企业源凭证>）
  → 企业服暂存 {DATA_DIR}/relay-transit/{transitId} + sidecar JSON，返回 {fileName,size,contentType}
  → 桌面端回环响应 JSON → 企业服解包 → 返回调用方 {transitId, downloadPath, fileName, size, contentType}
调用方下载
  GET /api/relay/file-transit/:transitId?token=<JWT>   （同账号校验，文件流直出）
```

- 桌面端离线：`forwardRequest` 抛 `DEVICE_OFFLINE(409)`，调用方收到明确错误。
- transitId 一次性（randomUUID），不做事前登记；sidecar 在上传时落盘，下载时校验 `userId` 与 TTL。
- 服务重启丢失在途 transit：调用方重试即可，无需恢复逻辑。

## 3. 变更清单（精确到函数级）

### 3.1 企业服 enterprise-chat/server

**新文件 `src/service/relay-transit.ts`**（暂存层，无 DB）：

- 常量：`TRANSIT_DIR = path.join(DATA_DIR, 'relay-transit')`、`TRANSIT_TTL_MS = 60 * 60 * 1000`、`UUID_RE`（校验 transitId 防路径穿越）。
- `resolveTransitPath(transitId)`：校验 UUID 格式 → `{TRANSIT_DIR}/{transitId}`；非法即抛错。
- `saveTransitFile({ transitId, userId, fileName, contentType, data: Buffer })`：写文件 + sidecar `{transitId}.json`（`{userId, fileName, contentType, size, createdAt, expiresAt}`）。
- `getTransitMeta(transitId)`：读 sidecar；文件或 sidecar 缺失、`now > expiresAt` → null。
- `cleanupExpiredTransits()`：扫描目录，按 sidecar.expiresAt（缺失则回退 mtime）删除过期文件与 sidecar。
- `startRelayTransitCleanup()`：`setInterval(cleanupExpiredTransits, 15min).unref()`，跳过目录不存在。

**修改 `src/app.ts`**：`startNotificationDispatcher()` 之后调用 `startRelayTransitCleanup()`。

**修改 `src/routes/relay.ts`** 新增 3 个路由：

1. `POST /device/:deviceId/transit`（调用方 JWT）
   - body 校验：`projectId`（数字）+ `filePath`（非空字符串）。
   - `transitId = randomUUID()`；`forwardRequest(deviceId, userId, { method:'POST', path:'/api/file/upload-transit', headers:{'Content-Type':'application/json'}, body: Buffer.from(JSON.stringify({transitId, projectId, filePath})) }, { headerTimeoutMs: 120_000 })`（buffer 模式）。
   - 解包 `result.body` JSON：`code !== 0` → 502 `{code:502, message}`；`RelayError` → 现有 `relayErrorResponse`。
   - 成功返回 `{code:0, data:{transitId, fileName, size, contentType, downloadPath: '/api/relay/file-transit/'+transitId}}`（不带 token，由前端拼 `?token=`）。
   - 审计：`recordAudit({ action:'file-transit', deviceId, filePath })`。
2. `POST /transit/upload`（桌面端企业源 JWT；multipart）
   - `transitId` 取 query，UUID 校验；`const file = await request.file()`，无文件 → 400。
   - 流聚合为 Buffer → `saveTransitFile`（userId = `request.userId`，fileName = `file.filename`，contentType = `file.mimetype`）。
   - 返回 `{code:0, data:{transitId, fileName, size}}`。
3. `GET /file-transit/:transitId`（JWT header 或 `?token=`，auth 插件已支持）
   - `getTransitMeta` null → 404；`meta.userId !== request.userId` → 403。
   - `reply.type(meta.contentType)` + `Content-Disposition: attachment; filename*=UTF-8''...` + `Content-Length` → `reply.send(fs.createReadStream(path))`。

### 3.2 桌面端 desk-chat/server

**修改 `src/relay/tunnel-client.ts` `executeLoopback`**：headers 增加 `headers['x-relay-source-id'] = this.source.id;`（仅回环本机，不出机器）。

**修改 `src/routes/file.ts`** 新增路由 `POST /upload-transit`：

- 仅允许中继回环：`request.headers['x-relay-request'] !== '1'` → 403。
- body：`{transitId, projectId, filePath}` 全必填 → 400。
- 企业源解析：`resolveSource(request.headers['x-relay-source-id'])`，失败回退 `getDefaultEnterpriseSource()`；非 enterprise → 500。
- 文件定位：`resolveProjectRoot(Number(projectId))` → `resolveProjectPath` → `validateRealPathWithinProject`（与 /delete 一致，防 symlink 逃逸）→ `fs.stat`；目录 → 400；`size > 50MB` → 413（与企业服 multipart 上限一致）。
- 上传：`fs.readFile` → `new FormData()`（`transitId` field + `file` = `new Blob([buffer], {type: contentType})` 带 filename）→ `fetch(`${source.baseUrl}/api/relay/transit/upload?transitId=...`, { method:'POST', headers:{Authorization:`Bearer ${source.credential}`}, body: form })`；非 2xx 或 `code!==0` → 502 带企业服 message。
- contentType：按扩展名小映射（png/jpg/jpeg/gif/webp/svg/pdf/docx/xlsx/pptx/txt/md/csv/json/html/zip），默认 `application/octet-stream`。
- 返回 `{code:0, data:{transitId, fileName, size, contentType}, message:''}`（与 file.ts 其他路由风格一致）。

### 3.3 前端 packages/chat-list

**修改 `src/service/relay-scope.ts`** 新增：

```ts
export interface RelayTransitFile { transitId: string; fileName: string; size: number; contentType: string; downloadPath: string; }
export async function requestFileTransit(deviceId: string, projectId: number, filePath: string): Promise<RelayTransitFile>
// POST /api/relay/device/:id/transit（不在 RELAY_ROUTED_PREFIXES 内，直连企业服）
export function buildTransitFileUrl(downloadPath: string): string
// origin + downloadPath + ?token=<USER_TOKEN>（getLocalStore(USER_TOKEN)，同 workspace-file-url.ts 用法）
export async function downloadDesktopFileViaTransit(project: {deviceId: string; id: number}, filePath: string): Promise<void>
// requestFileTransit → <a href=buildTransitFileUrl(...) download=fileName> 触发浏览器下载
```

**修改 `src/components/file-list-viewer/index.enter.tsx` `handleDownloadFile`**：入口处判断 `(currentProject as any)?.backend === 'desktop'` → `setDownloadingPath(path)` 后走 `downloadDesktopFileViaTransit(currentProject, path)`，失败复用现有 `download_file_failed` 提示，finally 清 downloadingPath；非 desktop 项目走原 `service.readBlob` 路径不动。

### 3.4 不改动

- 企业服 DB（无新表）、桌面端登出/吊销逻辑、RELAY_ROUTED_PREFIXES、exec 协议帧、agent-loop/预览组件。

## 4. 约束

- Babel：`??` 与 `||` 混用必须加括号（前端代码）。
- i18n：本期复用现有 `common.download_file_failed` 文案，不新增 key；若实现中确需新增，`locales/language/{zh-CN,en-US}/base.json` 双语同步。
- 大小上限 50MB 与企业服 multipart/bodyLimit 对齐；超限桌面端直接 413，不发起上传。
- 代码注释中文。

## 5. 验证

1. `cd enterprise-chat/server && npx tsc --noEmit`：不新增错误（既有 74 个无关错误忽略）。
2. `cd desk-chat/server && npx tsc --noEmit`：0 错误。
3. E2E（dev：企业服 127.0.0.1:3000、桌面端 127.0.0.1:3002，账号 lhy@hot.com/123456，桌面端开启「允许移动端控制」）：
   - 企业端 Web 打开 desktop 项目文件列表 → 点下载 → Network：`POST /api/relay/device/:id/transit` 200 且 data 含 downloadPath；随后浏览器直接 `GET /api/relay/file-transit/:id?token=...` 200 收到文件流，文件可打开、字节数一致。
   - 桌面端离线时下载 → 报错提示（409 DEVICE_OFFLINE）。
   - `~/.Sally` 项目放一个 >50MB 文件验证 413 友好报错。
   - transit 目录确认文件落盘、1h 后可被清理（可临时把 TTL 调小手工验证后还原）。
