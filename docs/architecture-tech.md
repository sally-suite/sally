# SALLY SUITE — Office 插件技术架构图

> 技术视角：仅覆盖 Microsoft Office（Word / Excel / PowerPoint / Outlook）插件链路，不含 Google Workspace / WPS / OnlyOffice 及桌面客户端。

## 总体技术架构

```mermaid
flowchart TB
    classDef host fill:#E8F1FF,stroke:#2F6FED,color:#0B3D91
    classDef core fill:#FFF7E6,stroke:#D48806,color:#613400
    classDef backend fill:#F0FAF0,stroke:#389E0D,color:#135200
    classDef infra fill:#F5F7FA,stroke:#8A94A6,color:#333

    subgraph Office["Microsoft Office 宿主"]
        direction LR
        W["Word"]
        X["Excel"]
        P["PowerPoint"]
        O["Outlook"]
    end

    subgraph OfficeChat["office-chat — Office Add-in 工程（Webpack 5 + Babel）"]
        direction LR
        ENTRY["src/doc-chat/index.tsx 等入口<br/>Office.onReady → render()"]
        SHAREAPI["_share/api/*<br/>api.ts 接口声明 ('POST /auth/login')<br/>STREAM / STREAMLINE / PROXY<br/>Office.js 实现 + *.mock.ts"]
        MANIFEST["manifest.xml<br/>Office Add-in 清单 / sideload 调试"]
    end

    subgraph ChatList["packages/chat-list — 核心包（平台无关，npm workspace）"]
        direction LR
        APPS["apps/<br/>doc / sheet / slide / email / email-read<br/>createMemoryRouter + render()"]
        PAGES["pages/<br/>chat-panel / create-agent / python-editor ..."]
        COMP["components/<br/>chat-list / message-list / composer / card-*"]
        PLUGINS["plugins/ — Agent 定义 (IChatPlugin)<br/>Sally / Vision / Image / Python / Translate / Eric ..."]
        STORE["store/<br/>ChatContext / UserContext"]
        SERVICE["service/<br/>message.ts (chat/completions)<br/>session / memory / log"]
        TOOLS["tools/<br/>按 docType 归类的函数调用 (Tools)"]
        TYPES["types/api/* — 接口契约"]
        LOCAL["local/local.ts + config/llm.ts<br/>模型与供应商配置"]
    end

    subgraph LibPkgs["本地依赖包 (workspaces)"]
        MATH["mathml2omml / omml-to-latex<br/>ooxml-to-latex / pptxgenjs"]
        CAP["license / code-edit / chart-edit"]
    end

    subgraph Backend["后端（二选一部署形态）"]
        direction TB
        subgraph Cloud["公有云：web-chat (Next.js, Vercel submodule)"]
            WC["/api/* 接口：chat_proxy (SSE 流式)<br/>用户 / Agent / 会话 / 文件<br/>public/ 托管各端构建产物 (CDN)"]
        end
        subgraph Private["私有化：enterprise-chat"]
            ES["server (Fastify 5 + TypeScript)<br/>JWT (@fastify/jwt) / chat_proxy<br/>Agent 管理 / 内置 Agent 配置<br/>文件解析 (pdf-parse / jszip / cheerio)"]
            ADMIN["web-admin (React 18 + Vite + Tailwind)<br/>管理后台：用户 / Agent / 权限"]
            PG[(PostgreSQL<br/>Sequelize 6)]
        end
    end

    LLM["LLM Provider<br/>OpenAI / DeepSeek / ...（openai SDK 兼容）"]

    Office -->|"Office.js API"| MANIFEST
    MANIFEST --> ENTRY
    ENTRY -->|"alias: chat-list / @api"| APPS
    APPS --> PAGES --> COMP
    PLUGINS --> SERVICE
    SERVICE -->|"IAPIFunction"| SHAREAPI
    SERVICE --> TOOLS
    TOOLS -->|"Office.js 读写文档"| Office
    STORE --> COMP
    ChatList --> LibPkgs
    LOCAL --> SERVICE
    TYPES -.->|"契约约束"| SHAREAPI

    SHAREAPI -->|"Authorization: Bearer<br/>withRetry 指数退避"| WC
    SHAREAPI --> ES
    ADMIN -->|管理 API| ES
    ES --> PG
    WC --> LLM
    ES -->|"openai SDK"| LLM
    SERVICE -.->|"用户自配 apiKey<br/>直连 (service/open-ai.ts)"| LLM

    class Office,OfficeChat host
    class ChatList,LibPkgs core
    class Backend backend
    class LLM infra
```

## 关键技术要点

| 主题 | 说明 |
| --- | --- |
| 宿主机制 | Office Add-in（Office.js），`manifest.xml` sideload；`Office.onReady` 后调用 `chat-list/apps/<docType>` 的 `render()` |
| 模块注入 | Webpack alias 把 `chat-list`、`@api` 指向核心包与各平台 `_share/api` 实现 |
| 渲染/路由 | React 18 + `createMemoryRouter`（内存路由，适配 iframe 插件场景）+ 懒加载 |
| 状态 | ChatContext / UserContext + `localforage`（IndexedDB）持久化会话 |
| 接口契约 | `types/api/*` 定义 interface，每个 docType 四件套配套：apps / plugins / tools / `_share/api` |
| HTTP 客户端 | `chat-list/utils/request.ts`：Bearer token、指数退避重试（500/502/503/504 ×3）、`ErrorWithCode`、401 登出 |
| 流式对话 | `_share/api` 声明 `STREAMLINE /chat_proxy`，走 `interceptFetchByStream`，SSE 逐行返回 |
| 直连模式 | 用户自配 apiKey 时 `service/open-ai.ts` 直连 OpenAI 兼容接口，不经过后端 |
| 公有云部署 | 各平台构建产物复制到 `web-chat/public/<package>/<模块>/`，Vercel 托管 |
| 私有化部署 | `enterprise-chat/server` esbuild bundle → Docker / docker-compose / PM2；`web-admin` 管理后台 |

## 单次对话技术链路（精简版）

```mermaid
sequenceDiagram
    participant O as Office 文档<br/>(Word/Excel/PPT/Outlook)
    participant E as office-chat 入口<br/>Office.onReady
    participant C as chat-list<br/>apps → plugins → service
    participant API as _share/api<br/>STREAMLINE
    participant B as 后端<br/>web-chat / enterprise-chat
    participant L as LLM

    E->>C: render(docType, plugins)
    C->>API: chatStreamLine("STREAMLINE /chat_proxy")
    API->>B: POST /api/chat_proxy (SSE, Bearer token)
    B->>L: openai SDK 转发
    L-->>B: 流式 token
    B-->>C: SSE 逐行返回
    C->>O: tools/<docType> 经 Office.js 读写文档
    O-->>C: 文档内容 → 回传 LLM 继续推理
```
