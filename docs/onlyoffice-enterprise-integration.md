# OnlyOffice 集成配置方案（企业版 / 开发者版）

> 目标：在 web-admin 增加「OnlyOffice 集成」管理菜单，支持管理员配置接入**客户已有的 OnlyOffice 企业版**（Enterprise/PE）或继续使用内置**开发者版**（documentserver-de），并按版本自动切换 AI 改稿通道。

---

## 1. 背景与差异

| 能力 | 开发者版（documentserver-de） | 企业版（客户已有 DS） |
|------|------------------------------|----------------------|
| 嵌入编辑（session + callback） | ✅ | ✅（链路相同） |
| Automation API（`createConnector`，编辑器外驱动的侧边栏 Agent） | ✅ | ❌（许可不开放） |
| 自定义插件（`Asc.plugin.callCommand`） | ✅ | ✅ |
| Command API / DocBuilder | ✅ | 视许可 |

因此：
- **开发者版**：维持现状，父页面 `createConnector()` 注册 Automation connector，`document-agent` 前端循环直接驱动编辑器。
- **企业版**：改走**插件桥**——在编辑器 config 中注入 autostart 插件（由企业服务端托管，同源），父页面与插件 iframe 通过 `postMessage` 通信，插件内部转成 `Asc.plugin.callCommand` 执行，对上层 `@api/doc|sheet|slide` 工具链完全透明。

## 2. 配置模型

新增 DB config 键（KV，沿用现有 Config 模型；env 兜底）：

| 键 | 说明 | env 兜底 |
|----|------|----------|
| `onlyoffice_edition` | `developer` \| `enterprise` | `ONLYOFFICE_EDITION`（默认 `developer`；旧值 `community` 映射为 `enterprise`） |
| `onlyoffice_url` | DS 浏览器侧地址 | `ONLYOFFICE_URL` |
| `onlyoffice_internal_url` | DS → app 下载文件地址 | `ONLYOFFICE_INTERNAL_URL` |
| `onlyoffice_ds_internal_url` | app → DS（callback 保存等） | `ONLYOFFICE_DS_INTERNAL_URL` |
| `onlyoffice_jwt_enabled` | JWT 开关 | `ONLYOFFICE_JWT_ENABLED` |
| `onlyoffice_jwt_secret` | JWT 密钥 | `ONLYOFFICE_JWT_SECRET` |

实现集中读取层 `server/src/utils/onlyoffice-config.ts`：DB 优先 → env 兜底，短 TTL 缓存（10s）。以下调用点统一改造：
- `app.ts` `/api/server-config`（`onlyOfficeUrl` / `onlyOfficeEdition`）
- `routes/onlyoffice-editor.ts`（session / file / callback）
- `utils/onlyoffice-jwt.ts` 的 secret 来源

管理员改配置即时生效，无需重启容器。

## 3. Web-admin「OnlyOffice 集成」页

- 路由 `/onlyoffice-config`（`App.tsx`），菜单项（`layouts/nav.tsx`），i18n（zh-CN / en-US）。
- 表单（react-hook-form + zod，仿 `Config.tsx`）：
  - 版本单选（enterprise / developer）+ 说明文案（企业版不支持 Automation API，AI 侧边栏走插件模式）
  - DS 外部地址、两个内部地址
  - JWT 开关 + 密钥
- 「测试连接」：`POST /api/admin/onlyoffice/test` —— 服务端请求 DS `/healthcheck` + 校验 app→DS 互通，返回结果展示。
- 读写：`GET/PUT /api/admin/onlyoffice/config`（复用 getConfig/saveConfig KV 模式，admin 鉴权与其它 admin 路由一致）。

## 4. C 端版本分叉（packages/chat-list）

1. `/api/server-config` 返回 `onlyOfficeEdition: 'developer' | 'enterprise'`。
2. `OnlyOfficeEditor`：
   - edition = `enterprise` 时跳过 `createConnector()`；
   - session 接口（企业版）在 `editorConfig` 注入 `plugins: { autostart: [{ name, url(s) 指向企业服务端托管的 doc-chat 插件 }] }`。
3. 新增 `utils/onlyoffice-plugin-bridge.ts`（父页面侧）：
   - postMessage 协议：`{ kind: 'onlyoffice-bridge', action: 'callCommand' | 'executeMethod' | 'attachEvent' | 'detachEvent', requestId, payload }`，插件端回 `{ action: 'result' | 'event', requestId, payload }`。
   - 提供 `createPluginBridgeConnector(iframeGetter)`，返回满足 `OnlyOfficeAutomationConnector` 结构的 connector，注册进 `setOnlyOfficeEnterpriseConnector` —— 上层工具链零改动。
4. 插件端（doc-chat 插件内新增 bridge 脚本）：监听父页面消息 → `Asc.plugin.callCommand` / `executeMethod` → postMessage 回传。
5. 开发者版路径保持不变；未拿到 connector 时优雅降级（编辑/协同可用，Agent 工具提示不可用）。

## 5. 部署编排与文档

- `docker-compose.yml` / `docker-compose.onlyoffice.yml`：企业版模式可不启动内置 onlyoffice service（说明走法），`.env.example` 补充配置项说明。
- `release/README.md`、`enterprise-chat/docs/ONLYOFFICE-DOCKER.md` 补充企业版对接说明（DS 白名单、内网地址、JWT、插件 autostart 支持度）。

## 6. 实施顺序（对照本文档执行）

- [x] P1-1 服务端 `onlyoffice-config.ts` 读取层 + 调用点改造
- [x] P1-2 管理路由 `GET/PUT /api/admin/onlyoffice/config` + `POST /api/admin/onlyoffice/test`
- [x] P1-3 web-admin 页面 / 菜单 / 路由 / i18n
- [x] P1-4 server-config 下发 edition；`OnlyOfficeEditor` 企业版跳过 connector
- [x] P2-1 企业版 session 注入 autostart 插件配置
- [x] P2-2 `onlyoffice-plugin-bridge.ts`（父页面侧 connector 实现）
- [x] P2-3 插件端 bridge 脚本（doc-chat 插件内）
- [x] P2-4 compose / 文档更新

## 7. 风险与注意

1. 客户 DS 版本对 `editorConfig.plugins.autostart` 支持度需实测；老版本回退手动安装插件包（`AddInOnlyOffice` 下载页已有 zip 打包能力）。
2. 客户 DS 必须能访问企业 app 的 `/api/onlyoffice/file/...`（`onlyoffice_internal_url` 即为此配置），DS 侧可能需 `ALLOW_PRIVATE_IP_ADDRESS`。
3. JWT 双向校验逻辑已封装，仅换 secret 来源，企业版默认建议开启。
4. 改配置后 DS 文档 key 缓存与正在编辑的会话可能冲突，建议配置页提示「保存后建议刷新文档页」。
