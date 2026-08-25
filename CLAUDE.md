# CLAUDE.md — mate-chat（SALLY SUITE）

> 本文件给 LLM（Claude Code 等）提供项目整体架构、关键概念、目录约定与常用命令，读一次即可建立全局认知，后续无需重复"理解项目"。内容基于源码归纳，若与代码不一致以源码为准。

---

## 1. 项目是什么

**mate-chat** 是一个 **Agent 驱动的 Office 办公套件插件（copilot）** 集合，名为 **SALLY SUITE**。

核心思路：把"聊天式 Agent 交互"内嵌到 Word、Excel、PowerPoint、Outlook、WPS、OnlyOffice、Google Workspace（Apps Script）等宿主环境里，用户用自然语言让 Agent 操作文档 / 表格 / 幻灯片 / 邮件。

架构分层：

```
┌─────────────────────────────────────────────────────────────┐
│  各平台宿主项目（office-chat / wps-doc / only-chat / ...）     │
│  每个项目实现自己平台的宿主 API（_share/api/*）                │
│  Webpack 通过 alias 把 "chat-list" 和 "@api" 指向各自实现     │
├─────────────────────────────────────────────────────────────┤
│  核心包 packages/chat-list（UI + Agent 逻辑，平台无关）        │
│  - apps/*           渲染入口（doc/sheet/slide/email/...）     │
│  - pages/           路由页面（chat-panel 等）                 │
│  - components/      通用组件（聊天列表、卡片等）               │
│  - plugins/         各 docType 的 Agent（IChatPlugin 实现）   │
│  - store/           ChatContext / UserContext 状态管理       │
│  - service/         API 调用、日志、会话等                    │
│  - tools/           按 docType 归类的函数调用（tool）          │
│  - types/api/*      平台 API 的"接口契约"（interface）        │
├─────────────────────────────────────────────────────────────┤
│  web-chat（git submodule）                                    │
│  Next.js 后端/托管服务，部署到 Vercel，提供模型代理 + 各类接口   │
│  构建产物 dist/ 被复制到 web-chat/public/ 发布                 │
└─────────────────────────────────────────────────────────────┘
```

---

## 2. 仓库布局（Monorepo + Git Submodule）

根目录是 monorepo，用 **npm workspaces**（`packages/*`）+ **git submodule**（web-chat 等）。

- **`packages/`** — npm workspace 包，核心是 `chat-list`。
  - `packages/chat-list` — 平台无关的核心包（UI / Agent / 状态 / 接口类型）。
  - `packages/mathml2omml`、`packages/pptxgenjs`、`packages/omml-to-latex`、`packages/ooxml-to-latex` 等 —— 被内部引用的本地工具包（如公式、PPT 生成）。
  - `packages/license`、`packages/code-edit`、`packages/chart-edit`、`packages/openkey` 等 —— 其他能力包。
- **平台项目（各自独立 webpack 工程，都有自己的 `package.json` 和 `node_modules`）**：
  - `office-chat` — 真正的 Microsoft Office（Word/Excel/PowerPoint/Outlook/OneNote）Add-in。核心示例。
  - `wps-doc` / `wps-sheet` / `wps-slide` — WPS 三件套。
  - `only-chat` — OnlyOffice。
  - `outlook-chat` — Outlook 邮件（含 email-read-v2 / email-vsto 等模块）。
  - `doc-chat` / `sheet-chat` / `slide-chat` — Google Workspace Apps Script 版本（用 clasp 推送到 Google）。
  - `sally-chat`、`side-chat`、`note-chat`、`excel-formula`、`desk-chat` — 其他形态（桌面版、浏览器侧栏、公式等）。
- **git submodule（部署/后端，不随主仓库提交代码）**：
  - `web-chat`（Next.js 后端服务，Vercel 部署）、`web-chat-zh`（中文站）、`sally-cdn`（静态 CDN）、`pandoc-server`、`mcp-server`、`paper-search-mcp`。

> 注意：`desk-chat/server/public/` 下有很多已构建的 bundle，搜索代码时要避开这些产物目录，直接搜 `packages/chat-list` 等源码。

---

## 3. 核心包 `packages/chat-list`（最重要的部分）

模块名 `chat-list`，全包源码用 `import ... from 'chat-list/xxx'` 引用。子目录：

| 目录 | 作用 |
| --- | --- |
| `apps/` | 每个 docType 的**渲染入口**（doc/sheet/slide/email/email-read/chat/side/note/...），内部创建 `createMemoryRouter` 并导出 `render()`，由平台入口调用 |
| `pages/` | 路由页面组件：`chat-panel`（聊天主界面）、`create-agent`、`python-editor`、`search-paper`、`prompt-manage` 等 |
| `components/` | 大量通用 React 组件，聊天 UI 主体在 `components/chat-list`、`message-list`、`composer`、`main`、各类 `card-*` |
| `plugins/` | **Agent 定义**，实现 `IChatPlugin`，按 docType 提供插件列表（如 `doc.tsx` 导出 `[Sally, Vision, Image, Infographic, Eric]`） |
| `store/` | 状态：`chatContext.tsx`（聊天/Agent 状态）、`userContext*.tsx`（登录态） |
| `service/` | 业务逻辑：`message.ts`（模型对话）、`log.ts`、`session.ts`（会话持久化）、`users.ts`、`memory.ts`、`react/`、`writing/` 等 |
| `tools/` | **函数调用（tool）注册表**，按 docType 分类：`doc`/`sheet`/`slide`/`email`/`side`/`chat`/`tool`，入口 `tools/index.ts` 的 `toolMap[docType]` |
| `types/` | 类型定义，`api/` 下是**平台接口契约**（doc.ts / sheet.ts / slide.ts / email.ts / gpt.ts / user.ts） |
| `config/` | 配置：`site.ts`（后端 base URL）、`llm.ts`（模型列表）、`model.ts`、`urls.ts`、`tools.ts`、`word-style.ts` |
| `local/` | localStorage / token / license 存储（`local.ts`，desk/side 有变体） |
| `locales/` | i18n（`i18n`，多语言） |
| `msb/` | **消息总线**（`bus.ts` / `public.ts`），用户与 Agent 之间 pub/sub |
| `mcp/` | MCP（Model Context Protocol）客户端，连接 MCP Gateway，发现并适配外部工具 |
| `hook/` | 自定义 hooks（useMessages、useChatTree、useModel、useProject、usePrompts 等） |
| `utils/` | 工具函数（`request.ts` 封装的 HTTP 客户端、`api.ts` 的 `gen()`、`chat.ts`、文档/OOXML 转换等） |
| `api/` | 顶层 API 聚合（备用；平台通过 alias 注入自己的实现） |
| `assets/`、`data/`、`skills/` | 静态资源 / 数据 / skill 定义 |

### 3.1 渲染入口与路由（apps + Main）

以 Word 为例，链路：

1. 平台入口 `office-chat/src/doc-chat/index.tsx`：`Office.onReady(() => { render(); })`
2. `render()` 来自 `packages/chat-list/apps/doc/index.tsx`：创建 `createMemoryRouter`（懒加载各 page），调 `createRoot(container).render(<Main router={router} docType="doc" plugins={plugins} />)`
3. `plugins` 来自 `chat-list/plugins/doc`，`docType` 传入用于上下文。

`components/main/index.tsx` 是全局 Provider 组装：

```
<ThemeProvider><TooltipProvider><AlertProvider>
  <UserProvider>
    <ChatProvider docType={docType} plugins={plugins}>
      <RouterProvider router={router} />   // 先弹 Welcome 再进入
    </ChatProvider>
  </UserProvider>
</AlertProvider></TooltipProvider></ThemeProvider>
```

> 有多个变体：`main/index.desk.tsx`、`store/userContext.{chat,desk,office,side,wps}.tsx`、`service/log.desk.ts` 等，按平台/形态切换。

### 3.2 聊天主界面

`pages/chat-panel/index.tsx` → `components/chat-list/index.tsx`（聊天列表 UI）：
- 从 `ChatContext` 取 `messages / loading / typing / sendMsg / plugin / plugins / docType / mode / status / platform / fileList / mcpRegistry / viewMode` 等。
- 顶部 `ChatHeader`，中部消息列表 / 树形视图（`TreeView`，`viewMode`），底部 `Composer` 输入框 + 工具栏。
- 消息类型 `ChatMessageType`：`text / card / tool / progress / file / parts / email` 等，由 `renderMessageContent` 分派渲染。
- 支持 `mode`：`chat`（聊天列表）或 `custom`（`plugin.render()` 自定义 UI）。

### 3.3 状态管理 ChatContext

`store/chatContext.tsx` 的 `ChatProvider` 维护整个聊天/Agent 状态（`ChatState`），关键点：
- **`sendMsg`**：处理用户消息 → 附加 `dataContextItems` 上下文 → `appendMsg` → `publish(message)` 到消息总线。
- **`subscribeMessage`**：订阅总线，回调里调 `plugin.onReceive(message)` 交给当前 Agent 处理；处理结果通过 `showMessage` 或 `appendMsg` 回流。401 时登出。
- **`chatByModel`**：包装 `service/message` 的 `chat()`（带流式回调），设置 `model`/`agent`。
- **模型/供应商**：`useModel`（model、provider、apiKey、baseUrl、enableThinking）。
- **项目文件**：`useProject`（currentProject、projects、loadProjects）。
- **提示词**：`usePrompts`（loadPrompts，登录后加载）。
- **树形视图**：`useChatTree`，支持线性↔树形切换、分支、会话树持久化。
- **MCP**：`MCPRegistry`（连接 `MCP_GATEWAY_URL = https://mcp.sally.bot`），`addUserMCPServer` / `removeUserMCPServer`，auth header 从 localStorage 恢复。
- **会话持久化**：状态从 `!done → done` 时 `saveChatHistory()`（IndexedDB，`initDB(docType)`）。
- 暴露的 `context.current` 即为 `ChatState`，被注入到每个 plugin 的 `context` 属性，供 Agent 调用。

### 3.4 用户态 UserContext

`store/userContext.tsx` 的 `UserProvider`：
- 启动时 `checkUserState()`（`userApi.checkUser()`），维护 `user`（email/type/state/version/exp/isAuthenticated…）、`points`、`monthlyQuota`。
- `checkLicense(licenseKey)` 用 license 兑换 token；`signOut()` 清 token/license。
- 通过 `userApi`（`@api/user`）访问后端。
- 未登录时 `setOpenLogin(true)` 弹登录框，聊天前会 `checkAuth()`。

### 3.5 插件/Agent（IChatPlugin）

`types/plugin.tsx` 定义：
- **`DocType`**：`'sheet' | 'doc' | 'slide' | 'chat' | 'side' | 'email' | 'note'`。
- **`Platform`**：`'google' | 'office' | 'only' | 'chrome' | 'wps' | 'other'`。
- **`ModeType`**：`'chat' | 'custom' | 'mixed'`。
- **`IChatPlugin`**：一个 Agent 的完整契约——`name/icon/action/description/instruction/quickReplies/onQuickReply/onSend/onLoad/memory/context/docType/isCustom/models/config`，以及 `buildTools`/`buildAgentTools`/`buildColAgents` 等工具构建方法。
- **`ChatPluginBase`**：抽象基类，实现了 mixin 应用、`push()`（写 memory 并 `userApi.sentMessage`）、工具注册指令等。

**关键文件**：
- `plugins/doc.tsx` → `export const plugins = [Sally, Vision, Image, Infographic, Eric]`。
- `plugins/sally-doc/index.tsx`：`class Sally extends ChatPluginBase implements IChatPlugin`，`action='sally'`，`instruction` 来自 `prompt/instruction.md`，`introduce` 返回欢迎卡片，实现 `onReceive`（调用 `chatByModel`、tools、处理结果并写回文档）。
- `plugins/custom/index.tsx`：用户自定义 Agent（`CustomAgent`），从后端 `getAgents` 动态创建并追加到插件列表。
- `plugins/index.tsx`：`findPlugin` / `findMatchPlugin`（按 `@` 提及切换 Agent）。

### 3.6 消息总线 msb

`msb/bus.ts` + `msb/public.ts`：一个轻量 pub/sub（topic='public'）。
- 用户发送消息：`publish(message)`。
- 订阅：`subscribe(callback, { sender, mentions, role })` 按来源/角色过滤。
- 用户消息发给当前 plugin（`role:'user'`, `sender: plugin.action`），plugin 返回的 assistant 消息也经总线回流。
- 其他 plugin 只有被 `@mention` 时才会收到。

---

## 4. 平台 API 契约与实现（核心机制）

**接口契约**定义在 `packages/chat-list/types/api/*.ts`，是"接口应该长什么样"的约定：

| 契约文件 | 接口 | 说明 |
| --- | --- | --- |
| `doc.ts` | `IDocService` | Word：insertText/insertTable/insertImage/getSelectedText/setParagraphStyle/setTableStyle/setListStyle/getDocumentContent/getOoxml/executeCommands/getComments... |
| `sheet.ts` | `ISheetService` | Excel：getValues/setValues/setFormula/getRangeA1Notation/insertImage/AddChart/createPivotTable... |
| `slide.ts` | `ISlideService` | PPT：addSlide/addText/addImage/addTable/... |
| `email.ts` | `IEmailService` | Outlook：createEmail/sendEmail/getEmails/reply/... |
| `gpt.ts` | `IGptService` | LLM：chat/embeddings/speechToText/... |
| `user.ts` | `IUserService` | 用户/代理/项目/文件/记忆/会话/技能等后端接口 |

**每个平台项目都有一份 `_share/`**，例如 `office-chat/src/_share/`：
```
_share/
  add-on/     # 真正调用宿主 API（Office.js / WPS / OnlyOffice）的实现
  api/        # 把 add-on 的实现包装成符合契约的 Service 类（doc.ts / sheet.ts / ...）
  types/      # 平台侧的类型定义（index.ts）
```

**实现方式**：`_share/api/doc.ts` 里 `class DocServiceMock implements IDocService`，把每个方法赋值成 `_share/add-on/doc.ts` 导出的函数（`insertText = insertText` 等），最后 `export default new DocServiceMock()`。

### 4.1 平台通过 Webpack alias 注入实现（关键）

`office-chat/webpack.cdn.config.js` 的 `resolve.alias`：
```js
alias: {
  "@api": path.resolve(__dirname, "src/_share/api"),
  "@codemirror/state": "chat-list/node_modules/@codemirror/state",
}
```
- `@api/*` → 本平台的 `_share/api/*`。所以源码里 `import docApi from '@api/doc'`、`import userApi from '@api/user'` 会解析到各自平台的实现。
- `chat-list` 通过 node_modules（workspace 软链）指向 `packages/chat-list`。
- 每个平台 tsconfig 里也有对应 `paths`（如 `"@api/*": ["src/_share/api/*"]`）供 IDE 解析。

**按模块构建**：入口是 `src/<模块名>/index.tsx`（如 `doc-chat`、`sheet-chat`、`slide-chat`、`latex`、`references`、`ai-format`、`vba`…）。`build-cdn.mjs` 遍历 `src/` 下所有非 `_` 目录，逐个执行：
```
webpack --config webpack.cdn.config.js --mode production --name <模块名>
```
Webpack 里 `resolve.extensions` 按模块名映射后缀（如 `doc-chat` 用 `.word.tsx/.doc.tsx/.office.tsx`），确保同一个组件在不同平台挑到对应后缀的实现。

### 4.2 模块拆分（splitChunks）

`webpack.cdn.config.js` 对 vendor 拆块：`codemirror`、`math`（mathjax/katex/mermaid）、`docutil`（docx/pptxgenjs/mammoth）、`utils`（lucide/jszip/zod…）、`commons`。产物带 `contenthash`，`publicPath` 指向 CDN/线上地址（`https://www.sally.bot/<package>/<name>/`）。

---

## 5. 后端 API 调用（HTTP + 流式）

### 5.1 接口声明 `api.ts`

每个平台的 `_share/api/api.ts` 声明所有后端接口，格式 `方法 路径`（方法后跟一个空格）：
```js
const api = {
  login: 'POST /auth/login',
  chat: 'POST /chat_proxy',
  chatStreamLine: 'STREAMLINE /chat_proxy',
  getAgents: 'POST /agent/get_agents',
  ...
};
```
支持动态路径参数（如 `getSession: 'GET /history/get_session/:id'`）。特殊方法：
- `STREAM` / `STREAMLINE` → 流式（走 `http.interceptFetchByStream / StreamLine`）。
- `PROXY` → 代理图片等。

`_share/api/index.ts` 用 `gen()`（`chat-list/utils/api.ts`）把上述声明批量转成请求函数，导出 `APIFunction`（类型 `IAPIFunction`）。`gen` 会把相对路径拼上 `/api` 前缀，GET 转 query、POST 转 JSON body。

### 5.2 HTTP 客户端 `chat-list/utils/request.ts`

- 请求自动带上 `Authorization: Bearer <token>`（`getToken()`），base URL 来自 `config/site.ts` 的 `SHEET_CHAT_SITE`（默认 `https://www.sally.bot`）。
- 内置**指数退避重试**（`withRetry`，默认 500/502/503/504 重试 3 次）。
- 错误统一为 `ErrorWithCode`，`401` 触发登出逻辑。
- `RequestConfig`/`StreamRequestConfig` 支持 `hideErrorAlert`、`parseChunk`、`retry`。

### 5.3 LLM 对话

- `service/message.ts`：`chat()`（非流式）与 `completions()`，内部用 `@api/gpt` 的 `chat`/`chatStreamLine`，构建 provider 专属参数（`buildProviderModelOptions`）。
- `service/open-ai.ts`：直连 OpenAI 兼容接口（当用户配置了 apiKey 时，不走 sally 后端）。
- 模型配置：`config/llm.ts`（`MODEL_LIST`、`DEFAULT_MODEL='deepseek-chat'`）、`config/model.ts`、`config/openai.ts`。

---

## 6. 部署与发布（构建产物 → web-chat → Vercel）

- 各平台 `build` 脚本把 `dist/<模块>` 复制到 **`web-chat/public/<package>/<模块>/`**（见 `office-chat/package.json` 的 `build` 与 `webpack.cdn.config.js` 的 `FileManagerPlugin`）。
- `web-chat` 是 Next.js 后端/托管，`vercel.json` 部署到 Vercel。`public/` 里的静态插件被 CDN 化引用；后端提供 `/api/*` 接口（模型代理、用户、Agent、文件、会话等）。
- 常见发布脚本（根 `package.json`）：`push:office`、`push:all`、`push:wps`、`push:doc`、`push:web`（提交 web-chat submodule）、`push:code`（提交主仓库）、`push:cdn`（sally-cdn）。

> 注意：`web-chat`、`sally-cdn` 等是独立 git 仓库（submodule），改完要分别在对应目录提交/推送。

---

## 7. 关键工具链 / 约定 / 注意事项

- **语言/构建**：TypeScript + React 18 + Webpack 5（各平台独立工程）+ Babel（`@babel/preset-env/typescript/react`，支持 styled-jsx）。根 tsconfig 用 `paths` 映射 `chat-list/*`、`@api/*`、`mathml2omml`、`pptxgenjs`。
- **样式**：Tailwind CSS（`tailwind.config.js`）+ Less + CSS；全局样式在 `chat-list/assets/css/`（`global.css`、`common.less`、`chatui-theme.less`、`markdown.less`）。图标注册 `chat-list/components/icon/svg-icons-register`。
- **i18n**：`chat-list/locales/i18n`，多语言（`zh-CN/zh-TW/en-US`…），用 `useTranslation`。有英文/中文两套发布（office-chat vs office-chat-zh，web-chat vs web-chat-zh）。
- **路由**：`react-router-dom` v6 `createMemoryRouter` + 懒加载（内存路由，适配插件 iframe 场景）。
- **状态**：React Context（ChatContext / UserContext）+ 自定义 hooks + `localforage`（IndexedDB）持久化会话。
- **平台检测**：`utils/common.ts` 的 `platform()` 通过检测全局对象判断：`window.google.script`→google、`window.Office`→office、`window.Asc`→only、`window.chrome.storage`→chrome、`window.wps/Application`→wps、否则 other。
- **docType 与模块名关系**：一个 `docType` 对应 `apps/<docType>` 入口 + `plugins/<docType>` 插件集 + `tools/<docType>` 工具集 + `_share/api/<docType>.ts` 契约实现。新增平台/模块时四者要配套。
- **本地开发**：各平台 `npm run dev`（webpack serve，`dev_server_port` 默认 3001）；Office 用 `office-addin-debugging` + `manifest.xml` sideload（支持 `start:desktop` / `start:web`）。`MOCK=true` 可走 mock 实现（`_share/api/*.mock.ts`）。
- **避免踩坑**：
  - 搜源码请忽略 `desk-chat/server/public/**`、各 `dist/**` 中的 bundle 产物。
  - `web-chat` 等 submodule 与主仓库分开提交。
  - 改接口契约（`types/api/*`）要同时更新每个平台的 `_share/api/*` 实现，否则别的主机编译报错。
  - 模型、供应商配置在 `chat-list/local/local.ts` + `service/message.ts` 里读取，改模型默认值看 `config/llm.ts`。
