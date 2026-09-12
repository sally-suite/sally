# SALLY SUITE（mate-chat）系统架构图

> 基于仓库源码与 `CLAUDE.md` 归纳生成。图使用 Mermaid，GitHub / VS Code 可直接渲染。

## 1. 总体架构分层

```mermaid
flowchart TB
    subgraph Hosts["平台宿主端（各自独立 Webpack 工程）"]
        OFF["office-chat<br/>Microsoft Office Add-in<br/>(Word/Excel/PPT/Outlook/OneNote)"]
        WPS["wps-doc / wps-sheet / wps-slide<br/>WPS 三件套"]
        ONLY["only-chat<br/>OnlyOffice"]
        OUTLOOK["outlook-chat<br/>Outlook 邮件"]
        GOOGLE["doc-chat / sheet-chat / slide-chat<br/>Google Workspace Apps Script"]
        OTHER["sally-chat / side-chat / note-chat<br/>desk-chat / excel-formula"]
    end

    subgraph Core["核心包 packages/chat-list（平台无关）"]
        APPS["apps/*<br/>各 docType 渲染入口 (render)"]
        PAGES["pages/*<br/>chat-panel 等路由页面"]
        COMP["components/*<br/>聊天 UI / 消息列表 / 卡片"]
        PLUGINS["plugins/*<br/>Agent 定义 (IChatPlugin)<br/>doc/sheet/slide/email ..."]
        STORE["store/*<br/>ChatContext / UserContext"]
        SERVICE["service/*<br/>message / session / memory / react"]
        TOOLS["tools/*<br/>按 docType 归类的函数调用 (Tools)"]
        TYPES["types/api/*<br/>平台 API 接口契约"]
    end

    subgraph APIs["各平台宿主 API 实现（Webpack alias 注入）"]
        SHARE["_share/api/*<br/>api.ts 声明 + 平台实现<br/>(Office.js / WPS JSAPI / OnlyOffice / Apps Script)"]
    end

    subgraph LocalPkgs["本地工具包 (npm workspaces)"]
        MATH["mathml2omml / omml-to-latex<br/>ooxml-to-latex / pptxgenjs"]
        CAP["license / code-edit / chart-edit / openkey"]
    end

    subgraph Backend["后端服务"]
        direction TB
        WEBCHAT["web-chat (Next.js, Vercel)<br/>模型代理 / 用户 / Agent / 会话 / 文件<br/>+ 托管各端构建产物 (静态 CDN)"]
        ENTERPRISE["enterprise-chat/server<br/>(Fastify + PostgreSQL, 自托管私有部署)<br/>JWT 认证 / Agent 管理 / chat_proxy"]
        ADMIN["enterprise-chat/web-admin<br/>(React 18 + Vite 管理后台)"]
        AUX["pandoc-server / mcp-server<br/>paper-search-mcp / sally-cdn"]
    end

    LLM["LLM Provider<br/>OpenAI / DeepSeek / ..."]

    Hosts -->|"alias: chat-list / @api"| Core
    Core -->|"接口契约调用"| SHARE
    Core --> LocalPkgs
    SHARE -->|"REST / SSE 流式 /api/*"| WEBCHAT
    SHARE -->|"REST / 流式（私有部署）"| ENTERPRISE
    ADMIN -->|"管理 API"| ENTERPRISE
    ENTERPRISE --> PG[(PostgreSQL)]
    WEBCHAT --> LLM
    ENTERPRISE -->|"openai 兼容代理"| LLM
    Core -.->|"用户自配 apiKey 直连"| LLM
```

## 2. 单次对话调用链路

```mermaid
sequenceDiagram
    participant U as 用户
    participant H as 宿主端入口<br/>(如 office-chat/src/doc-chat)
    participant A as chat-list/apps/docType<br/>(render + MemoryRouter)
    participant P as plugins/docType<br/>(Agent: IChatPlugin)
    participant S as service/message<br/>(chat / completions)
    participant API as _share/api<br/>(APIFunction)
    participant B as 后端<br/>(web-chat 或 enterprise-chat/server)
    participant T as tools/docType<br/>(函数调用)
    participant D as 文档宿主<br/>(Office.js / WPS / OnlyOffice)

    U->>H: 输入自然语言
    H->>A: Office.onReady → render(docType, plugins)
    A->>P: 加载 Agent 列表，ChatContext 保存状态
    P->>S: chat(messages, instruction, tools)
    S->>API: chatStreamLine (STREAMLINE)
    API->>B: POST /api/chat_proxy (SSE 流式)
    B->>S: 流式返回 LLM 响应
    S->>P: 解析回复 / 工具调用
    P->>T: 执行 tool（函数调用）
    T->>D: 调用宿主 API 读写文档
    D-->>T: 文档内容 / 操作结果
    T-->>P: 工具结果回传，继续对话循环
    P-->>U: 渲染消息与卡片结果
```

## 3. 企业版（enterprise-chat）内部结构

```mermaid
flowchart LR
    subgraph Admin["web-admin — 管理后台 (sally-enterprise-admin)"]
        direction TB
        R["React 18 + Vite + TypeScript"]
        UI["Radix UI / Tailwind CSS / Recharts<br/>react-hook-form + zod / i18next"]
    end

    subgraph Server["server — 私有部署服务端 (sally-enterprise)"]
        direction TB
        F["Fastify 5<br/>JWT / Cookie / CORS / Multipart / Static / Compress"]
        BIZ["Agent 管理 / chat_proxy / 用户认证<br/>文件解析 (pdf-parse / jszip / cheerio / xml2js)<br/>serpapi 搜索 / 内置 Agent 默认配置"]
        ORM["Sequelize 6 ORM"]
    end

    PG[(PostgreSQL)]
    LLM["OpenAI 兼容 LLM 服务"]
    CLIENTS["各平台客户端<br/>(Office / WPS / OnlyOffice 插件)"]
    DEPLOY["Docker / docker-compose / PM2"]

    CLIENTS -->|"/api/* REST + 流式"| F
    Admin -->|"管理 API"| F
    F --> BIZ --> ORM --> PG
    BIZ -->|"openai SDK 代理"| LLM
    Server -.->|部署| DEPLOY
```

## 4. docType 四件套约定

每新增一个平台/文档类型，需要配套四处：

```mermaid
flowchart LR
    DT[docType] --> A1["apps/docType<br/>渲染入口"]
    DT --> A2["plugins/docType<br/>Agent 插件集"]
    DT --> A3["tools/docType<br/>函数调用工具集"]
    DT --> A4["各平台 _share/api/docType.ts<br/>平台 API 契约实现"]
```

## 5. 构建与发布流

```mermaid
flowchart LR
    SRC["各平台源码"] -->|"webpack build"| DIST["dist/模块"]
    DIST -->|"复制"| PUB["web-chat/public/package/模块/"]
    PUB -->|"Next.js + vercel.json"| VERCEL["Vercel / CDN 静态托管"]
    ENTER["enterprise-chat"] -->|"esbuild bundle + Docker"| DEPLOY["自托管部署<br/>(docker-compose / PM2)"]
```
