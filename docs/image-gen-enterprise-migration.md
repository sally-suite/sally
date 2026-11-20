# 生图能力迁移：desk-chat → enterprise-chat（server + web-admin）

> 日期：2026-11-19　状态：已实施（代码层验收通过；运行时 e2e 项待真实模型联调）
> 相关文档：[image-preview-and-image-gen.md](./image-preview-and-image-gen.md)（desk 侧能力总览）

## 1. 背景与范围

desk-chat 已落地统一生图栈：统一 Images API（`POST /api/images/generations`，有参考图即编辑、无参考图即生成）、`create_images` server 工具、声明式 provider 注册表（含 golden 测试）、web-admin 生图模型配置页（server 下发内置供应商/模型目录）。

本次将其迁移到 enterprise-chat（多租户自托管），覆盖 **server** 与 **web-admin**。用户端无需改动：`packages/chat-list` 的 enter 构建与 desk 构建共享同一客户端（`packages/chat-list/api/api.ts`、`service/open-ai.ts` 已按现有契约调用 `POST /api/images/generations` 与 `/image_models/get_models`），服务端保持契约不变即可。

## 2. 已确认决策（2026-11-19）

| # | 决策点 | 结论 |
|---|--------|------|
| 1 | `create_images` 启用方式 | **仅按需启用**：不进 enterprise 的 `DEFAULT_TOOLS`；注册进工具 registry 后，会话请求的 tools 池传入或 `siege` 安装时可用 |
| 2 | 生图模型配置作用域 | **系统级共享**：新表去掉 desk 的 `email` 维度，web-admin 管理员统一配置，全体用户共用 |
| 3 | `/api/images/proxy` SSRF 防护 | **迁移时同步加入**（现实现直接 fetch 任意 URL，多租户下有 SSRF 风险）；desk 侧后续跟进同款实现 |
| 4 | DeepBricks 旧生图路径 | **彻底移除**：`llm/image_deepbricks.ts`、`types/image.ts` 的 `IGetImagesOptions`、`constants/llm.ts` 的 `DEEPBRICKS_API_KEY/DEEPBRICKS_BASE_URL`；未配置模型时直接报错引导管理员配置 |

## 3. 现状盘点

### 3.1 desk 资产清单（迁移源）

| 文件 | 行数 | 说明 |
|------|------|------|
| `desk-chat/server/src/llm/image/providers.ts` | 139 | 声明式 provider 注册表：provider/host → endpoint 路由，模型族匹配单点 `imageModelFamily()` |
| `desk-chat/server/src/llm/image/providers.test.ts` | 101 | 路由 golden 测试，迁移后用于证明路由逻辑零回归 |
| `desk-chat/server/src/llm/image/provider-catalog.ts` | 277 | server 内置的供应商/模型目录（随代码发布，非 DB），供 admin 配置页消费 |
| `desk-chat/server/src/llm/image/dispatch.ts` | 150 | adapter（openai-generations / openai-edits / openai-unified / chat-image-output）与 endpoint 分发 |
| `desk-chat/server/src/llm/image/aliyun-multimodal.ts` | 178 | DashScope 多模态 endpoint 适配 |
| `desk-chat/server/src/llm/image/minimax-image.ts` | 130 | MiniMax H3 适配 |
| `desk-chat/server/src/llm/image/siliconflow.ts` | 148 | SiliconFlow / volcengine compat payload 适配 |
| `desk-chat/server/src/llm/image/edit-prompt.ts` | 53 | 编辑模式提示词清洗（剥离坐标/方框/百分比） |
| `desk-chat/server/src/llm/image/debug-log.ts` | 43 | 生图调试日志 |
| `desk-chat/server/src/constants/bailian-image.ts` | 49 | Bailian host 常量 |
| `desk-chat/server/src/service/image-model.ts` | 96 | 模型解析（capability 校验、默认/回退）、5 分钟缓存、catalog 组装 |
| `desk-chat/server/src/models/image_model_configs.ts` | — | Sequelize 表（2026-11-19 已完成表名统一并移除 `email` 字段；老表 `user_image_models` 数据由 `models/sync.ts` 一次性搬迁） |
| `desk-chat/server/src/routes/images.ts` | 70 | 统一 `/generations` + `/proxy`（proxy 无防护，迁移时按决策 3 加固） |
| `desk-chat/server/src/routes/image-models.ts` | 11 | 用户端 `/image_models/get_models` |
| `desk-chat/server/src/routes/admin-image-models.ts` | 116 | admin CRUD + `provider_catalog` + 默认模型设置 |
| `desk-chat/server/src/services/agent-loop/tools/create-images.ts` | 209 | `create_images` server 工具（读参考图→dispatch→落盘 PNG→返回 markdown 路径） |
| `desk-chat/server/src/services/agent-loop/tools/fs.ts` | — | 需一并平移的辅助：`resolveAgentImagePath`、`findFileByBasename` |
| `desk-chat/web-admin/src/pages/ImageModels.tsx` | 1016 | 生图模型配置页 |
| `desk-chat/web-admin/src/service/image-catalog.ts` | — | 目录加载与表单默认值（数据源为 server 下发的 catalog） |
| `desk-chat/web-admin/src/api/admin.ts` | — | `fetchImageProviderCatalog` 等 API 封装 |

### 3.2 enterprise 现状

- `enterprise-chat/server/src/routes/images.ts` 已注册（`/images` 前缀），但 `/generations` 是 DeepBricks dall-e-3 硬编码实现，`/proxy` 无任何校验。
- agent-loop：`services/agent-loop/registry.ts` 提供 `registerTool` 与 `resolveToolsForSession`（`DEFAULT_TOOLS ∩ 会话 tools 池` + `dynamicTools` LRU）；`tools/index.ts` 统一 import 注册；`ServerTool` 签名 `execute(args, signal, ui?, ctx?)` 与 desk 工具兼容。
- `validatePathSafe(path)`（`tools/fs.ts`）为单参沙箱版（agent-loop-sandbox `resolvePath`），无 desk 的 `{ write: true }` 选项；`file_edit` 等已用同款路径写文件，语义等价。
- DB：PostgreSQL + Sequelize；`models/sync.ts` 集中 import 模型 + `ensureIndexes` 原生 SQL 建索引。
- admin 路由：`routes/admin.ts` 统一 `preHandler` 鉴权（`isAdminUser`）+ `onResponse` 写操作审计 hook —— 新增 admin 路由直接注册即可获得鉴权与审计；已有 `MASKED_PASSWORD` 掩码先例。
- web-admin：`api/client.ts` + `api/admin.ts`；i18n 为 `locales/language/zh-CN.ts` / `en-US.ts` 单 TS 文件。

## 4. 迁移设计

### 4.1 数据库：统一表名 `image_model_configs`

desk 与 enterprise 使用**同名表** `image_model_configs`（desk 侧已完成改名并移除 `email` 字段；老表数据由 `models/sync.ts` 在 `sync({alter:true})` 后一次性 `INSERT ... SELECT` 搬迁，新表已有数据则跳过，老表保留不删）。enterprise 新建同构表（无历史数据，直接建表）：

```
id, provider, model, adapter(默认 openai-generations), capabilities(TEXT, JSON
getter/setter), baseUrl, apiKey, isDefaultGenerate, isDefaultEdit, createdAt, updatedAt
```

- enterprise 新建 `models/image_model_configs.ts`（与 desk 定义一致，含 capabilities 序列化逻辑），并在 `models/sync.ts` 注册。
- 去重语义：`(provider, model)` 唯一。enterprise 建议在 `ensureIndexes` 追加 `CREATE UNIQUE INDEX IF NOT EXISTS ...`；desk 不加硬唯一索引（沿用 findOrCreate 语义，避免老数据重复行导致启动失败）。

### 4.2 服务端生图库：`server/src/llm/image/` 整体平移

9 个文件 + `constants/bailian-image.ts` 原样拷贝，仅调整 import 路径（enterprise 的 constants 目录结构一致）。

**行为差异（决策 4）**：`service/image-model.ts` 平移时，模型列表为空时不再走 desk 的 `dall-e-3` 兜底，改为抛 `ImageModelCapabilityError('No image model configured... Configure one in Admin → Image models.')`。

### 4.3 路由

| 路由 | 动作 |
|------|------|
| `routes/images.ts` `/generations` | 按 desk 重写：`resolveImageModel` + 编辑时 `buildImageEditPromptForApi` 清洗 + `dispatchImageGeneration`；capability 不满足时响应附加 `suggestedModel`；移除原 `version !== 'pro'` 门控（enterprise 无版本体系，实际门控 = 登录态 + Admin 已配置模型） |
| `routes/images.ts` `/proxy` | 保留现有响应形态，前置 **SSRF 防护**（见下） |
| `routes/image-models.ts` | 新增，挂 `/image_models` 前缀（`get_models` 返回 `{ list, defaultGenerate, defaultEdit }`），注册进 `routes/index.ts` |
| `routes/admin-image-models.ts` | 新增，`/admin` 前缀下注册进 `routes/admin.ts`，自动获得鉴权与审计；6 个端点与 desk 相同 + `provider_catalog` |

**SSRF 防护**（新 util，建议 `server/src/utils/ssrf-fetch.ts`）：

- 仅允许 `http`/`https` 协议；
- DNS 解析后校验目标 IP：拒绝私有段、环回、链路本地（含云厂商元数据 `169.254.169.254`）、保留段；
- 跟随重定向时逐跳复检；
- 响应大小上限 + 超时；`Content-Type` 必须为 `image/*`。

### 4.4 admin 端点安全：apiKey 审计掩码

enterprise `routes/admin.ts` 的 `onResponse` 审计 hook 会记录请求 body；`image_models/add_model` 的 body 含明文 `apiKey`。实现时沿用 `MASKED_PASSWORD` 先例，在审计侧对该端点做 `apiKey` 掩码（或在 hook 增加通用的 `apiKey` 字段掩码规则），避免密钥进审计日志。

### 4.5 `create_images` 工具

平移 `tools/create-images.ts`，适配点：

- `validatePathSafe(outRel)` 单参调用（去掉 `{ write: true }`）；
- 从 desk `tools/fs.ts` 平移 `resolveAgentImagePath` + `findFileByBasename` 到 enterprise `tools/fs.ts`（逻辑不依赖 desk 特有环境）；
- 未配置模型 / capability 不满足时的错误文案保留 desk 版（含 `suggestedModel` 提示）。

注册：`tools/index.ts` 追加 `import './create-images'`；**不改 `DEFAULT_TOOLS`**（决策 1）。暴露路径：会话请求 `body.tools` 池包含 `create_images`，或 `siege "tool install create_images"`。

### 4.6 DeepBricks 移除（决策 4）

- 删除 `llm/image_deepbricks.ts`、`types/image.ts` 的 `IGetImagesOptions`、`constants/llm.ts` 的 `DEEPBRICKS_API_KEY/DEEPBRICKS_BASE_URL`；
- `routes/images.ts` 重写后不再引用；
- **发布说明须注明破坏性变更**：升级后若未在 Admin 配置生图模型，原 dall-e-3 生图会报错（错误信息引导配置）。

### 4.7 web-admin

- `api/admin.ts`：补充 image_models 各端点封装；
- `service/image-catalog.ts`：平移；
- `pages/ImageModels.tsx`：平移（1016 行），适配 enterprise 的路由注册、菜单布局与 `api/client.ts` 鉴权；i18n 在 `locales/language/zh-CN.ts` / `en-US.ts` 增加页面文案 key；
- 菜单项：「生图模型 / Image Models」，与「模型配置」并列。

## 5. 实施步骤

按依赖顺序，每步可独立验证：

1. **生图库平移**：`llm/image/` 9 文件 + `constants/bailian-image.ts` + `providers.test.ts`（接入 enterprise 测试跑法）→ 跑 golden 测试证明路由零回归。
2. **DB 模型**：`models/image_model_configs.ts` + `sync.ts` 注册 + `(provider, model)` 唯一索引。
3. **服务 `service/image-model.ts`**：平移并改空目录为报错。
4. **用户路由**：`routes/image-models.ts`（`/image_models`）注册。
5. **统一 API**：重写 `routes/images.ts` `/generations`；实现 `utils/ssrf-fetch.ts` 并改造 `/proxy`。
6. **admin 路由**：`routes/admin-image-models.ts` + `routes/admin.ts` 注册 + apiKey 审计掩码。
7. **工具**：fs 辅助平移 + `tools/create-images.ts` + `tools/index.ts` 注册（不动 `DEFAULT_TOOLS`）。
8. **移除 DeepBricks**：删文件与常量，全仓 grep 确认无残留引用。
9. **web-admin**：api 封装 → catalog service → ImageModels 页面 → i18n → 菜单。
10. **整体验证**：`tsc --noEmit`、单测、下述验收清单。

## 6. 验收清单

代码层验证（tsc / 单测 / 静态检查）已于 2026-11-19 通过；标 ⏳ 的项需起服务 + 真实模型联调。

- [ ] ⏳ Admin 配置一个 `openai-generations` 适配器模型并设为默认生图；`/api/image_models/get_models` 返回 catalog（代码已实现；用户侧 get_models 已剥离 apiKey）
- [ ] ⏳ 会话（tools 池含 `create_images`）无 `image_paths` 生成图片，落盘 PNG 并返回 markdown 路径可预览
- [ ] ⏳ 带 `image_paths` 编辑（含图片预览标注 + 参考图流程绑定的多参考图）
- [x] 未配置任何模型时：API 与工具均报错并提示到 Admin 配置（无 dall-e-3 兜底，`service/image-model.ts` 抛 `ImageModelCapabilityError`）
- [x] 请求不支持 edit 的模型：报错响应含 `suggestedModel`（`routes/images.ts`）
- [ ] ⏳ `/api/images/proxy`：内网/环回/元数据地址被拒，公网图片正常代理（`utils/ssrf-fetch.ts` 已实现全部防护：协议/IP/重定向/大小/超时/Content-Type）
- [x] 非管理员访问 `/api/admin/image_models/*` 返回 403（admin preHandler）；`add_model` 审计日志 `apiKey` 已掩码（`MASKED_API_KEY`）
- [x] `DEFAULT_TOOLS` 不含 `create_images`（仍为 file_read/file_edit/shell）；工具已注册（`tools/index.ts` import），siege `tool search` 可见
- [x] 全仓无 `DEEPBRICKS` 残留引用（enterprise grep 为零）；客户端（chat-list enter 构建）无需改动，契约保持

## 7. 风险与备注

- **破坏性变更**：DeepBricks/dall-e-3 路径移除 + 无模型时直接报错，存量 pro 用户升级后需管理员先配置模型；发布说明必须写明。
- **审计安全**：apiKey 掩码是硬要求，不能依赖"稍后补"。
- **capabilities 序列化**：TEXT + JSON getter/setter 依赖 Sequelize 行为，平移时勿改成普通字段。
- **follow-up（desk 侧）**：SSRF 防护实现稳定后回移 desk 的 `/proxy`。desk 的 `dall-e-3` 空目录兜底已于 2026-11-19 移除（与 enterprise 对齐），本地无可用生图模型时改为**路由到已连接的 enterprise 服务器**：桌面企业模式用户（`~/.Sally/enterprise-session.json` 有 url+token）由 desk server 以 session JWT 调用服务端 `POST /api/images/generations`（`routes/images.ts` 的 `generateImagesViaEnterprise`，模式同 wiki `callEnterpriseChatProxy`）；未连接则报错引导 Admin 配置或连接远程服务器。配套改动：enterprise `/generations` 移除 `userVersion !== 'pro'` 门控（enterprise 无版本体系，登录用户 JWT 均为 basic；实际门控 = 登录态 + Admin 已配置模型），desk `/generations` 同样完全移除版本门控（与 `chat_proxy` 一致：仅要求登录态；Sally basic 用户此前在模型解析前即被 `VersionNotSupport` 挡住，导致本地模式下企业回退永不触发）。
- **provider catalog 随代码发布**（非 DB）：升级即更新内置供应商/模型预设，无需人工维护；自定义模型仍走 Admin 手工录入。
