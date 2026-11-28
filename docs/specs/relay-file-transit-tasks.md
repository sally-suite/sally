# Relay 文件云中转（transit）任务拆分

规格：docs/specs/relay-file-transit-spec.md

## Task 1 企业服暂存层 ✅
- 新建 `enterprise-chat/server/src/service/relay-transit.ts`：TRANSIT_DIR / TTL / UUID 校验 / saveTransitFile / getTransitMeta / cleanupExpiredTransits / startRelayTransitCleanup
- `src/app.ts` 启动时调用 `startRelayTransitCleanup()`
- 验证：tsc 无新增错误

## Task 2 企业服 transit 路由 ✅
- `src/routes/relay.ts` 新增 3 路由：POST /device/:deviceId/transit（指令下发+解包回环响应）、POST /transit/upload（multipart 接收）、GET /file-transit/:transitId（同账号校验+文件流）
- 审计：transit 下发动作写 audit_logs
- 验证：tsc 无新增错误

## Task 3 桌面端 upload-transit ✅
- `desk-chat/server/src/relay/tunnel-client.ts`：executeLoopback 注入 `x-relay-source-id`
- `desk-chat/server/src/routes/file.ts`：新增 POST /upload-transit（x-relay-request 校验、源解析回退、路径防护、50MB 上限、HTTPS multipart 上传、扩展名 contentType 映射）
- 验证：tsc 0 错误

## Task 4 前端 transit 封装与下载入口 ✅
- `packages/chat-list/service/relay-scope.ts`：RelayTransitFile / requestFileTransit / buildTransitFileUrl / downloadDesktopFileViaTransit
- `packages/chat-list/components/file-list-viewer/index.enter.tsx`：handleDownloadFile desktop 项目分支走 transit
- 验证：sally-chat enter 变体构建通过

## Task 5 整体构建验证 ✅
- enterprise-chat/server tsc、desk-chat/server tsc、sally-chat webpack 构建

## Task 6 浏览器端到端验证 ✅
- dev 环境企业服 3000 + 桌面端 3002（127.0.0.1），lhy@hot.com/123456，桌面端开关开启
- 用例：正常下载（文件字节一致）、设备离线报错、>50MB 413、transit 目录落盘与清理
- 结论：API 级 md5 一致；浏览器真实 PDF 下载成功（contentType 推断正确）；离线 409、超限报错透传；sidecar expiresAt=+1h 落盘确认
