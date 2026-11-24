# Desk 端免激活 + 可选连接方案

> 目标：desk 桌面端安装后开箱即用（不再强制离线/在线激活），本地默认项目直接可见，用户可自行配置本地模型直接使用；nav-left 右下角提供「连接」入口，可选拉起 sally.bot 云端或企业端连接（沿用现有流程）。

## 一、现状分析（激活门控链路）

### 1.1 启动时的激活门控

- [userContext.desk.tsx](../packages/chat-list/store/userContext.desk.tsx) 的 `checkUserState()`：
  - 先同步企业端 session（`fetchRemoteSessionState` → 本地 desk server `GET /auth/enterprise/state`）；
  - 若 `isRemoteConfigured()`：以企业端会话决定 `isAuthenticated`，`hasSallyLicense` 单独跟踪；
  - 否则调用 `userApi.checkUser()` 校验 Sally license：过期 → `isAuthenticated: false` + `setOpenLogin(true)`；失败（未激活 401）→ `isAuthenticated: false`。
- [license-setting/index.desk.tsx](../packages/chat-list/components/license-setting/index.desk.tsx) 的 `checkKey()`：启动后无 token 则**强制自动弹出**激活对话框（`setOpen(true)`），这是"安装后必须激活"的直接来源。激活对话框同时承担企业服务器管理（`EnterpriseServerSettings`）。

### 1.2 运行时的认证门控点

| 位置 | 行为 |
| --- | --- |
| [chatContext.tsx L318-325](../packages/chat-list/store/chatContext.tsx#L318-L325) `checkAuth` | `!isAuthenticated` → `setOpenLogin(true)` 并拦截发送消息 |
| [chatContext.tsx L1042-1054](../packages/chat-list/store/chatContext.tsx#L1042-L1054) | `loadAgents` / `loadProjects` 依赖 `isAuthenticated` |
| [model-select/index.desk.tsx L293-298](../packages/chat-list/components/model-select/index.desk.tsx#L293-L298) | `!isAuthenticated` 时不加载模型列表（本地已配置模型也不显示） |
| [dispatch-user-message.tsx L85-86](../packages/chat-list/service/dispatch-user-message.tsx#L85-L86) | 请求 401 → 全局 `setUserState({ isAuthenticated: false })`，把本地模式也一并踢掉 |
| [chat-render/index.tsx L266](../packages/chat-list/components/chat-render/index.tsx#L266) | 依赖 `isAuthenticated` |
| [license-setting/index.desk.tsx L138-157](../packages/chat-list/components/license-setting/index.desk.tsx#L138-L157) | 底部角标按 `isAuthenticated` / `version` 渲染"激活"按钮或版本徽章 |

### 1.3 连接（远端）链路 — 保持不动

- **Sally 云端**：`checkLicenseOnline` → `login(licenseKey)` → desk server `POST /auth/login` 代理 sally.bot；`checkLicense` 走离线秘钥（本地校验）。两者成功后 `setToken(key)` 并写入 `activationType`。
- **企业端**：[enterprise-server-settings/index.desk.tsx](../packages/chat-list/components/enterprise-server-settings/index.desk.tsx) → `loginRemoteByEmail` → desk server `POST /sources/login`，token 由 desk server 保存（单一事实来源），客户端只留缓存（[local/remote.ts](../packages/chat-list/local/remote.ts)）。
- **互斥规则**：企业端连接会清掉 Sally 激活（desk server `clearSallyActivation`，见 [desk-chat/server/src/routes/auth.ts L220-255](../desk-chat/server/src/routes/auth.ts#L220-L255)），客户端同步清 `setToken('')`。

### 1.4 关键结论

- `IUserState` 已有 `hasSallyLicense` / `isRemoteAuthenticated` / `expired` 字段（[types/user.ts L27-53](../packages/chat-list/types/user.ts#L27-L53)），desk 混合模式的地基已打好，缺的只是把「本地可用」和「已连接云端」解耦。
- **后端必须改一处**：[desk-chat/server/src/plugins/auth.ts](../desk-chat/server/src/plugins/auth.ts) 的全局 hook 对所有 `/api/*` 请求做激活校验（无 license 且无企业 session 即 401），是本地功能被拦的真正门禁，需增加「本地模式」兜底（见 2.5）。激活/企业端/连接相关接口本身全部保留为可选流程。

## 二、方案设计

### 2.1 前端免改动部分（后端返回本地默认态后自动解锁）

`check_state` 返回 `code: 0` 的本地默认态（`activationType: 'local'`、`version: ''`、**无 key、无有效 exp、无 points**）后，前端激活门控自动失效：

- [userContext.desk.tsx](../packages/chat-list/store/userContext.desk.tsx) 主流程无需重构：`checkUser` 成功 → `isAuthenticated: true`；`hasValidLicense` 因无 `key` 返回 false；`exp` 为 0 → 不会触发过期弹窗分支。可选优化：显式置 `hasSallyLicense` 并更新 [types/user.ts](../packages/chat-list/types/user.ts) 字段注释。
- [chatContext.tsx](../packages/chat-list/store/chatContext.tsx) 的 `checkAuth` / `loadAgents` / `loadProjects` 均判 `isAuthenticated`，恒 true 后自然放行，无需改动。
- [chat-render/index.tsx](../packages/chat-list/components/chat-render/index.tsx) 同理无需改动。

> 注意：本地默认 profile 不能带 `key` 或过去式以外的有效 `exp`，否则 `hasValidLicense` 会误判为已激活；`points` 建议省略，避免积分 UI 显示假数据。

### 2.2 前端仍需改动的 4 处

| 文件 | 改动 | 原因 |
| --- | --- | --- |
| [license-setting/index.desk.tsx](../packages/chat-list/components/license-setting/index.desk.tsx) `checkKey()` | 删除无 token 时 `setOpen(true)` 的自动弹出（`memStore` 一并清理） | 最后一个强制激活残留，不删则启动即弹激活框 |
| [model-select/index.desk.tsx](../packages/chat-list/components/model-select/index.desk.tsx) `loadModels`（L176） | 本地模式（`version` 为空 / `activationType === 'local'`）下不按 version 过滤，展示完整列表 + 本地自定义模型 | `getModelList('')` 只返回 DEFAULT_MODEL，自定义模型会被吞掉 |
| [dispatch-user-message.tsx](../packages/chat-list/service/dispatch-user-message.tsx)（L85-86） | 401 分支化：Sally 云端请求失败 → 只置 `hasSallyLicense: false`（+ 过期提示），不改 `isAuthenticated`；本地模型失败 → 仅展示错误 | Sally 401 会全局踢出认证态，把本地模式一起打挂 |
| 连接 UI（2.3 / 2.4 / 2.7） | 对话框改造 + nav-left 连接按钮 + i18n | 需求本身，与激活解耦 |

### 2.3 license-setting 改造为「连接管理」对话框

改造 [license-setting/index.desk.tsx](../packages/chat-list/components/license-setting/index.desk.tsx)：

1. **删除自动弹出**：`checkKey()` 不再无 token 时 `setOpen(true)`，整个启动强制激活逻辑移除（`memStore` 一并清理）。
2. 对话框改为「连接」语义，保留现有三个 Tab 并重排：
   - **本地模式**（新增，默认 Tab）：说明"已可离线使用，前往设置配置自有模型 API Key"，附「打开模型设置」按钮（跳 `/admin/models`）；
   - **Sally 云端**（原"在线激活" + "离线激活"合并）：沿用现有秘钥流程文案与交互；
   - **企业服务器**：原样保留 `EnterpriseServerSettings`。
3. 头部标题按当前状态显示：`连接 Sally / 企业端`；过期提示（`user.expired`）仅出现在 Sally 云端 Tab。
4. 底部角标（L138-176）重做为连接状态徽章：
   - 企业端已连 → `企业端已连接`；
   - Sally 已激活 → 版本徽章（保留 `VersionPopupCard` 配额弹层）；
   - 都没有 → `本地模式`（可点击打开连接对话框）。

### 2.4 nav-left 右下角「连接」按钮

改造 [nav-left/index.desk.tsx](../packages/chat-list/components/nav-left/index.desk.tsx)（底部栏 L369-451）：

- 底栏右侧由 `InviteEarn + LicenseSetting` 调整为 **`ConnectionStatus`（新）**，沿用 `LicenseSetting` 的位置与尺寸（`text-xs` 徽章样式，见 2.3.4），点击打开连接对话框。
- 建议实现方式：将 2.3 的状态徽章 + 对话框抽成新组件 `chat-list/components/connection-manager/index.desk.tsx`，内部复用 `EnterpriseServerSettings` 与现有激活表单；`license-setting` 目录保留给 side/office 构建，desk 构建由 webpack `.desk.tsx` 解析优先命中新组件（在 nav-left 中直接改 import 即可）。
- 状态图标建议：`Cloud`（Sally 云端）/ `Building2`（企业端）/ `HardDrive`（本地模式），连接后带绿点标识。

### 2.5 后端：auth 插件增加「本地模式」兜底（必须）

后端真正的大门在 [desk-chat/server/src/plugins/auth.ts](../desk-chat/server/src/plugins/auth.ts) 的全局 `onRequest` hook（L148-184）：所有 `/api/*`（豁免 `/api/auth/*` 及非生产环境的 web-admin 前缀）在「无 Sally license 且无企业 session」时直接 401。前端 API 全部走 `/api` 前缀（`utils/api.ts` 恒定加 `/api`），不改此处，本地项目/agents/sessions/模型配置接口在生产模式下全部被拦。

改动（校验链 Sally → 企业 session 保持，追加第三优先级）：

1. **hook 兜底分支**：不返回 401，改为注入本地用户：
   ```ts
   const LOCAL_USER: UserInfo = { email: 'local@desk.chat', version: 'local' };
   ```
   `local@desk.chat` 作为稳定本地身份，用于 history / usage scoping。
2. **Sally 专属接口不依赖 hook 拦截**：`/api/chat_proxy` 已在 route 内自检（`provider === 'sally'` 时检查 `hasToken`，[chat-proxy.ts L159-163](../desk-chat/server/src/routes/chat-proxy.ts#L159-L163)）；实施时对 `models` / `image_models` / `wiki` / `agent-loop` / `skillhub` 等 route 核对内部凭证校验，缺失的补上。
3. **`resolveRequestUser`（L192-196）**：同样追加本地兜底，保证 `/workspace` 静态预览在未激活时可用。
4. **[routes/user.ts](../desk-chat/server/src/routes/user.ts) `check_state`**：hook 放行后 `sessionEmail` 分支（L107-122）需要区分本地与企业：`request.userVersion === 'local'` 时返回 `activationType: 'local'`、`version: ''` 的合成态（而非 `'session'`），前端据此显示"本地模式"。

### 2.6 默认本地项目开箱可用

- [apps/chat/index.tsx](../packages/chat-list/apps/chat/index.tsx) 路由 `/` 即默认本地项目（`ChatWorkspace`），`loadProjects` 放开门控后即默认可见，无需额外改动。
- 本地模型配置入口已有：`/admin/models`（`Models` 页）+ model-select 的 `ModelSetting` 弹层（`new-model` 配置自有 API Key/baseUrl），保持不动。

### 2.7 i18n

新增文案（[locales](../packages/chat-list/locales) base 命名空间，中英）：
`connection.title`、`connection.local_mode`、`connection.local_mode_desc`、`connection.open_model_settings`、`connection.sally_cloud`、`connection.enterprise`、`nav.connection_status_local` 等key。

## 三、改动文件清单

| 文件 | 改动类型 |
| --- | --- |
| `desk-chat/server/src/plugins/auth.ts` | 全局 hook 增加「本地模式」兜底用户（免 401），`resolveRequestUser` 同步 |
| `desk-chat/server/src/routes/user.ts` | `check_state` 返回本地默认态，区分 `activationType: 'local' / 'session'` |
| `desk-chat/server/src/routes/{models,image-models,wiki,agent-loop,skillhub}.ts` | 核对 Sally 代理 route 的内部凭证校验，缺失的补上 |
| `packages/chat-list/components/license-setting/index.desk.tsx` | 删除自动弹窗、改造为连接对话框 |
| `packages/chat-list/components/connection-manager/index.desk.tsx` | 新增（徽章 + 对话框，或并入 license-setting） |
| `packages/chat-list/components/nav-left/index.desk.tsx` | 右下角接入连接按钮 |
| `packages/chat-list/components/model-select/index.desk.tsx` | 本地模式模型列表不按 version 过滤 |
| `packages/chat-list/service/dispatch-user-message.tsx` | 401 分支化处理 |
| `packages/chat-list/types/user.ts` | 注释/字段语义更新（可选） |
| `packages/chat-list/locales/**` | 新增连接相关文案 |

不需要改动：`userContext.desk.tsx` 主流程、`chatContext.tsx` 门控、`chat-render/index.tsx`（后端本地默认态使其自动解锁）；enterprise-chat/server。

## 四、兼容性与风险

1. **老用户已有激活**：`checkUser` 成功路径不变，`hasSallyLicense` 正常置位，版本徽章与配额弹层不受影响。
2. **Sally / 企业端互斥**：保留现有互斥逻辑（连企业端清 Sally 缓存），对话框文案需提示。
3. **多构建隔离**：`dispatch-user-message.tsx` 为多构建共用文件，401 分支化需确认不影响 office/wps/side 构建语义；`license-setting` / `model-select` / `userContext` 已有 desk 变体，风险低。
4. **`loading` 初值**：`checkUserState` 失败也必须走到 `setLoading(false)`（现 finally 已保证），避免首屏卡 loading。
5. **points / monthlyQuota**：本地默认态不含 points，UI 侧隐藏积分入口；连接 Sally 后恢复。
6. **升级安装**：已存 token 的老版本升级后 `checkKey` 逻辑删除不影响；token 失效时不再弹窗，Sally 模型请求失败给出「重新连接」提示。
7. **后端放行后的能力边界**：hook 引入本地兜底后，Sally 云端能力（chat_proxy / 云端模型列表 / wiki / agent-loop 等）不得依赖全局 hook 拦截，必须在各自 route 内校验凭证（chat_proxy 已具备，其余需核对），避免本地模式下误调 sally.bot。
8. **本地身份稳定性**：`local@desk.chat` 一旦用于 history / usage scoping 即不可再变更，否则历史会话失联。

## 五、实施步骤

1. 后端：`plugins/auth.ts` 本地兜底 + `check_state` 本地默认态 + Sally route 凭证核对；
2. `license-setting` 删除自动弹窗、改造成连接对话框；
3. `model-select` 本地模式列表、`dispatch-user-message` 401 分支化；
4. 新增/接入 nav-left 右下角连接按钮；
5. i18n 文案；
6. 回归测试（见下）。

## 六、验收测试

- **开箱**：清空本地存储安装启动 → 不弹激活框，直接进入默认本地项目；会话/项目/Agent 列表正常加载。
- **本地模型**：`/admin/models` 配置自有 API Key → 对话可用；未配置时发送消息给出模型设置引导而非激活框。
- **连接 Sally**：连接对话框 → Sally 云端 Tab 在线/离线激活 → 版本徽章出现，云端模型可用；断开（signOut）后回本地模式。
- **连接企业端**：企业端 Tab 填 URL/账号登录 → `企业端已连接`，sources 刷新，Sally 缓存被清（互斥）；登出回本地模式。
- **过期**：Sally 许可过期的账号启动 → 本地模式可用，Sally Tab 显示续订提示。
- **多构建回归**：office / wps / side 构建激活流程不回归。
