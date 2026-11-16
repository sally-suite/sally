<div align="center">

# SALLY

**Agent 驱动的企业级 AI Office 解决方案 —— 聊天 · 协同 · 插件 · 私有化**

让 AI 走进「真文档」，而不是停在对话框里。

[![国际版](https://img.shields.io/badge/国际版-www.sally.bot-10B981)](https://www.sally.bot)
[![中国版](https://img.shields.io/badge/中国版-sallybot.cn-059669)](https://sallybot.cn)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
![Platforms](https://img.shields.io/badge/平台-Office%20%7C%20WPS%20%7C%20OnlyOffice%20%7C%20Web%20%7C%20桌面端-10B981)
![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)

[官网·国际](https://www.sally.bot) · [官网·中国](https://sallybot.cn) · [版本说明](#-线上版与开源私有部署版) · [快速开始](#-快速开始) · [私有部署](#企业用户私有部署本仓库开源内容) · [文档](#-文档索引)

*English README coming soon.*

![SALLY](docs/images/sally-suite-promo-visual-reference.png)

### 🚀 获取 SALLY（C 端线上版 · Office / WPS / OnlyOffice 插件）

**[🌐 国际版 www.sally.bot](https://www.sally.bot)** ｜ **[🌏 中国版 sallybot.cn](https://sallybot.cn)**

*官网注册账号，安装 Office / WPS / OnlyOffice 插件即可使用。*

*企业内网私有部署（本仓库开源内容）请见[版本说明](#-线上版与开源私有部署版)与[快速开始](#-快速开始)。*

</div>

---

## 💡 SALLY 是什么

**SALLY** 是一套 **Agent 驱动的全栈 AI Office 解决方案**。Agent 不只是在聊天框里给建议——它**自主规划任务、调用工具、直接读写文档**，把活真正干完。同一个 Agent 内核，接入企业办公的每一个入口——

- 🌐 **浏览器（私有部署版）**：企业工作台（项目工作区 + Agent 会话），用 **OfficeCLI** 在服务器上创建、编辑、**批量处理** docx / xlsx / pptx；
- 👥 **协同编辑页（私有部署版）**：基于 **OnlyOffice**，多人同屏编辑**同一份**文档，Agent 作为虚拟协作者加入，**人机双写、互不冲突**；
- 🖥️ **桌面 Office / WPS / OnlyOffice**：AI 插件嵌入 Word、Excel、PowerPoint、Outlook、WPS 三件套与 OnlyOffice 侧边栏，自然语言直接改当前文档；
- 🏢 **企业内网**：Docker **一键私有部署**，数据不出域，模型可对接内网大模型，管理后台统一管控。

> 一句话：**员工在熟悉的 Office / WPS 里用 Agent 改稿，团队在浏览器里多人 + Agent 同改一份文档，IT 在内网一键部署、统一管控——多端一套 Agent 能力。**

## 🧭 线上版与开源私有部署版

SALLY 提供两种使用形态，**本仓库开源的是私有部署版**：

| | 线上版（C 端） | 私有部署版（本仓库开源） |
| --- | --- | --- |
| 面向用户 | 个人用户，开箱即用 | 企业 / 团队，内网部署 |
| 访问方式 | [www.sally.bot](https://www.sally.bot)（国际）/ [sallybot.cn](https://sallybot.cn)（中国） | Docker 一键 / 离线安装 |
| 办公插件 | Office / WPS / OnlyOffice 插件 | Office / WPS / OnlyOffice 插件 |
| Web 工作台 | —（不含企业工作台 / OfficeCLI） | 企业工作台 + **`/admin` 管理后台**（用户 / 模型 / Agent / 审计） |
| 多人协同 / 人机双写 | — | OnlyOffice 多人同屏 + Agent 协同改稿 |
| 桌面客户端 | 本地服务 | **本地服务 + 云端可切换** |
| 后端 | — | `enterprise-chat` + `desk-chat`（**开源**） |
| 数据存储 | 官方云端 | 企业自有 PostgreSQL / 数据卷，**数据不出域** |

> 📦 **开源范围**：多端前端（Office / WPS / OnlyOffice 插件、Web 工作台等）+ `enterprise-chat`（企业服务端 + 管理后台）+ `desk-chat`（桌面客户端及其本地服务端）。线上 C 端版的后端 `web-chat` / `web-chat-zh` 为官方托管服务，不在开源范围内。

## 🎯 为什么企业需要它

| 企业痛点 | SALLY 的解法 |
| --- | --- |
| 通用聊天机器人改不了版式、公式、图表，产出还要人工排版 | Agent 直接操作**真实 Office 文件**：使用 OfficeCLI/Python 批量创建 / 修改服务器上的 docx·xlsx·pptx，格式保真 |
| 多人改一稿，邮件传附件、手工合并版本，冲突不断 | **OnlyOffice 协同页**多人同屏改同一份文档；AI 修改走协同流同步，**范围锁**支持多人并行 @AI 改稿 |
| 员工习惯桌面 Office / WPS，不愿切换新工具 | **AI 加载项**嵌入现有办公软件侧边栏，零迁移成本，选中文字即可润色 / 改写 / 翻译 |
| 数据敏感，不允许出企业内网 | **SALLY 企业版** Docker 一键 / 离线私有部署，PostgreSQL 本地存储，模型可接内网 Ollama / Qwen 等 |
| AI 工具不可控、不可审计 | 管理后台统一管理用户 / 模型 / Agent / 技能 / MCP，**审计日志**可追溯，Shell 权限三档管控 + Landlock 沙箱 |
| 固定 AI 助手无法贴合业务 | **自定义 Agent**：人设指令、可复用技能（Skills）、MCP 接入 ERP / CRM 等企业系统 |

## 🖥️ 多端全覆盖：一套 Agent 内核

以下为**私有部署版**的完整能力矩阵（线上 C 端版提供 Office / WPS / OnlyOffice 插件，见[版本说明](#-线上版与开源私有部署版)）：

| 使用端 | 项目 | 能力 |
| --- | --- | --- |
| Microsoft Office（Word / Excel / PowerPoint） | `office-chat` | 官方 Add-in 侧边栏，文档撰写 / 表格分析 / 幻灯片生成 |
| Microsoft Outlook | `outlook-chat` | 邮件撰写 / 回复 / 摘要 / 搜索，日程、待办、附件阅读 |
| WPS Office（文字 / 表格 / 演示） | `wps-doc` / `wps-sheet` / `wps-slide` | WPS 加载项，与 Office 版同等能力 |
| OnlyOffice | `only-chat` | OnlyOffice 插件，桌面 / 私有 Document Server 均可接入 |
| 浏览器 Web 工作台 | `sally-chat` | 项目工作区 + Agent 会话 + OfficeCLI 批量处理 + OnlyOffice 协同编辑 |
| 桌面客户端 | `desk-chat` | Electron 应用（Windows / macOS / Linux），本地服务 + 云端可切换 |
| 企业私有部署 | `enterprise-chat` | Fastify + PostgreSQL + 管理后台，Docker 一键 / 离线部署 |

所有端共享 [`packages/chat-list`](packages/chat-list) 这一平台无关内核（UI + Agent + 工具 + 状态 + API 契约），**功能一次开发，多端同步获得**。

## ✨ 核心能力

### 📄 四大办公助手（Office / WPS / OnlyOffice 插件）

在办公软件侧边栏里用自然语言完成工作，AI 直接读写当前文档：

| 助手 | 能做什么 |
| --- | --- |
| **文档助手**（Word / WPS 文字） | 按主题生成大纲与正文（含表格、图表）、选中段落润色 / 扩写 / 翻译、摘要插入、样式排版；支持**修订模式**替换，改动可审阅 |
| **表格助手**（Excel / WPS 表格） | 数据分析与洞察、公式生成与解释、自动插入图表、排序去重、汇总报表 |
| **幻灯片助手**（PowerPoint / WPS 演示） | 参考文档一键生成 PPT 大纲 → 逐页生成含配图的整页幻灯片，支持选中页修改与整体美化排版 |
| **邮件助手**（Outlook） | 撰写 / 回复 / 摘要邮件、语义搜索、提取待办写入 Microsoft To Do、生成日程更新日历、邮件自动分类、附件（Word / PDF）阅读总结 |

| Word | Excel |
| :---: | :---: |
| ![Word](docs/images/word.png) | ![Excel](docs/images/excel.png) |
| **PowerPoint** | **Outlook** |
| ![PowerPoint](docs/images/powerpoint.png) | ![Outlook](docs/images/outlook.png) |

> 💡 **想试试效果？** 到 [www.sally.bot](https://www.sally.bot)（国际）或 [sallybot.cn](https://sallybot.cn)（中国）注册账号，安装 Office / WPS / OnlyOffice 插件，即可在侧边栏让 Agent 帮您改稿。

### 👥 多人协同 + 人机双写（私有部署版 · 浏览器协同编辑页）

这是 SALLY 区别于普通 AI 插件的核心设计——**人和 Agent 都是协作者，改的是同一份文档**：

- **多人同屏**：基于 OnlyOffice 官方协同流，多人实时编辑同一份在线文档，无需拷贝合并；
- **AI 虚拟协作者**：文档专属会话里 `@AI` 下达指令，AI 的修改经编辑器写入后**通过协同流实时同步给所有人**；
- **并行改稿不冲突**：服务端**范围锁（range lease）**仲裁——Word 按段落 / 表格锚点、Excel 按 A1 区域、PPT 按页加锁，两人 @AI 改不重叠范围可并行，重叠自动排队；
- **在线状态机**：`IDLE / ONLINE_EDITING` 双状态 + 在线人数计数，有人在线时禁止离线覆盖改写，从机制上杜绝 AI 覆盖人工改动；
- **文档会话留痕**：每份文档绑定专属会话，多人边聊边改边指挥 AI，消息落库、多端同步，评审过程可追溯；
- **安全分享**：外链分享只读预览，访客**申请 → 所有者审批**后才能编辑，且仅能进入当前文档会话，看不到项目其他内容；权限可随时回收；
- **无人在线批量处理**：主页 Agent 会话调用 **OfficeCLI** 在工作区批量创建 / 规整 / 重构文件，适合模板填充、批量生成材料。

### 🌐 浏览器企业工作台（私有部署版）

- **项目工作区**：以「项目」组织文件，上传 / 预览 / 管理 docx·xlsx·pptx·pdf 等；
- **服务端 Agent 循环**：Agent 在服务器沙箱内执行文件工具、**OfficeCLI**、**Python**，批量任务不占用员工电脑；
- **项目协作**：所有者邀请成员或审批加入申请，团队共享同一工作区；
- **一键进入协同**：文件点击「编辑」即打开 OnlyOffice 协同页，与桌面插件改的是同一套文件体系。

### 🤖 可定制的 Agent（不是固定问答机器人）

- **自定义 Agent**：名称、人设指令、可用工具均可配置，多 Agent `@mention` 切换，管理员后台统一增删改；
- **技能 Skills**：可复用工作流（`SKILL.md`），支持技能市场安装，也能把对话中的经验沉淀为长期技能；
- **MCP 网关**：通过 MCP 协议接入 ERP / CRM / 知识库等企业系统，用户也可添加自己的 MCP Server；
- **受控执行**：Shell / 文件权限三档——**只读 / 工作区可写 / 完全访问**；完全访问默认关闭，需管理员显式开启且 Linux Landlock 沙箱可用，否则自动降级为逐条审批，安全兜底。

### 🏢 企业级私有部署与管控

- **一键部署**：Docker Compose（app + PostgreSQL + OnlyOffice）一条命令起服务；另有**全离线交付包**（镜像 tar + `install.sh`），内网服务器不联网、不接触源码即可安装，配套升级 / 备份 / 卸载脚本；
- **数据不出域**：文件、会话、用户数据全部落在企业自己的 PostgreSQL 与数据卷；模型网关支持 OpenAI 兼容接口、DeepSeek、Qwen、SiliconFlow，以及**内网 Ollama 等私有模型**；
- **管理后台**（`/admin`）：用户管理、全局模型配置、Agent / 技能 / MCP / 工具管理、审计日志、站点配置、OnlyOffice 集成配置；
- **对接已有 OnlyOffice 企业版**：客户已有 Document Server 可直接接入（插件桥模式），也可使用内置开发者版，管理后台可视化切换、即时生效；
- **生产就绪**：JWT 认证、Nginx HTTPS 反代 + SSE 流式、数据库迁移带 advisory lock 支持多实例 / 滚动发布。

## 🚀 快速开始

### 个人用户：C 端线上版

到 **[国际版 www.sally.bot](https://www.sally.bot)** 或 **[中国版 sallybot.cn](https://sallybot.cn)** 注册账号，然后在您常用的办公软件里安装 SALLY 加载项，在侧边栏直接使用：

| 平台 | 安装方式 |
| --- | --- |
| Microsoft Office | 打开 Word / Excel / PowerPoint →【加载项】→【更多加载项】→ 搜索 **SALLY**；或访问 [安装页](https://sallybot.cn/install/office) |
| WPS Office | 打开 [WPS 插件安装页](https://sallybot.cn/install/wps)，选择对应组件一键安装 |
| OnlyOffice | 打开 [OnlyOffice 插件安装页](https://sallybot.cn/install/onlyoffice) |

安装后点击功能区的【Sally】菜单打开侧边栏，登录并选择模型即可开始对话。详细图文操作见[《操作说明书》](docs/操作说明书.md)。

> 企业工作台、OfficeCLI 批量处理、管理后台、多人协同等完整能力由**私有部署版**提供，见下文。

### 企业用户：私有部署（本仓库开源内容）

部署后获得完整能力：企业工作台 + `/admin` 管理后台、OnlyOffice 多人协同 + 人机双写、Office / WPS / OnlyOffice 插件、桌面客户端本地 / 云端切换。

只需一台安装了 Docker 的内网服务器（建议 4 核 / 8GB / 40GB 起）：

```bash
cd enterprise-chat
cp .env.example .env
# 编辑 .env：POSTGRES_PASSWORD / JWT_SECRET / ADMIN_EMAILS / ADMIN_PASSWORD

docker compose up -d --build
# 聊天工作台 http://<内网IP>:3000
# 管理后台   http://<内网IP>:3000/admin
```

需要 OnlyOffice 在线协同编辑时，叠加编排文件：

```bash
docker compose -f docker-compose.yml -f docker-compose.onlyoffice.yml up -d
```

**完全离线的内网环境**：使用离线交付包（镜像 tar + 脚本），全程不联网、不接触源码：

```bash
cd sally-enterprise-release
./install.sh    # 自动检测 Docker → 加载镜像 → 生成随机密钥 → 启动 → 健康检查
```

配套 `upgrade.sh`（升级）、`backup.sh`（备份）、`uninstall.sh`（卸载）。详见[《离线私有化部署手册》](enterprise-chat/release/README.md)与 [OnlyOffice Docker 说明](enterprise-chat/docs/ONLYOFFICE-DOCKER.md)。

> 模型可全部走内网：在管理后台配置 OpenAI 兼容接口指向内网 Ollama / Qwen 等私有模型，**数据与推理都不出企业**。

### 开发者：本地运行

环境要求：**Node.js（LTS）+ npm**。本仓库是 **monorepo**（npm workspaces `packages/*`）+ **git submodule**（后端 / 部署仓库）。

```bash
git clone <repo-url> && cd mate-chat
npm install
npm run sub:init          # 初始化 pandoc-server / mcp-server 等辅助服务 submodule

# 开发某个平台（以 office-chat 为例）
cd office-chat
npm install
npm run dev               # webpack dev server，默认端口 3001

# Microsoft Office 本地调试（manifest.xml sideload）
npm run start:desktop     # 或 start:web
```

设置 `MOCK=true` 可使用 mock API（`_share/api/*.mock.ts`）离线开发前端。企业版服务端 / 管理后台开发见 [enterprise-chat/README.md](enterprise-chat/README.md)。

## 🏗️ 架构

**一个 Agent 内核，多端宿主接入；本仓库开源企业版与桌面版两套后端。**

```mermaid
flowchart TB
    subgraph Clients["使用端"]
        P1["Office / WPS / OnlyOffice 插件<br/>侧边栏改当前文档"]
        P2["浏览器工作台<br/>Agent + OfficeCLI 批量处理工作区文件"]
        P3["协同编辑页<br/>OnlyOffice 多人 + AI 同改一份文档"]
        P4["桌面客户端（Electron）"]
    end

    subgraph Core["packages/chat-list — 平台无关 Agent 内核"]
        C1["聊天 UI · Agent 插件 · 工具调用<br/>自定义 Agent · Skills · MCP · 会话状态"]
    end

    subgraph HostAPI["各平台宿主 API（_share/api/*，Webpack alias 注入）"]
        H1["Office.js / WPS JSAPI / OnlyOffice API"]
    end

    subgraph Backend["开源后端（本仓库）"]
        B2["enterprise-chat（Fastify + PostgreSQL）<br/>agent-loop · 协同锁 · 文档会话<br/>管理后台 /admin · 审计 · Shell 沙箱"]
        B3["desk-chat 内置本地服务（Fastify + SQLite）<br/>桌面客户端本地模式，可切换云端"]
    end

    LLM["LLM：OpenAI / DeepSeek / Qwen / 内网 Ollama …"]
    DS["OnlyOffice Document Server<br/>（内置开发者版或客户已有企业版）"]

    Clients --> Core --> HostAPI
    Core -->|"REST + SSE 流式"| B2
    Core -->|"REST + SSE 流式"| B3
    B2 --> LLM
    B3 --> LLM
    B2 <--> DS
    P3 <--> DS
```

> 线上 C 端版（[www.sally.bot](https://www.sally.bot) / [sallybot.cn](https://sallybot.cn)）使用官方托管的后端服务（`web-chat` / `web-chat-zh`，不开源），前端 Agent 内核与本仓库同源。

关键设计：

- **docType 四件套约定**：每个文档类型对应 `apps/<docType>`（渲染入口）+ `plugins/<docType>`（Agent）+ `tools/<docType>`（工具）+ `_share/api/<docType>.ts`（平台契约实现），新增平台四者配套即可；
- **接口契约驱动**：核心包只依赖 `types/api/*` 接口，各平台通过 Webpack alias 注入自己的实现，核心代码零平台分支；
- **协同服务端仲裁**：presence 状态机、范围锁、文档会话广播都在企业服务端，客户端只上报与消费。

更多架构图与调用链路见 [docs/architecture.md](docs/architecture.md)、[docs/architecture-tech.md](docs/architecture-tech.md)、[客户版架构概览](docs/architecture-customer.md)。

## 📁 仓库结构

```
mate-chat/
├── packages/                  # npm workspaces 核心包
│   ├── chat-list/             # ⭐ 平台无关内核：apps / pages / components / plugins(Agent)
│   │                          #    store / service / tools / types/api(接口契约) / locales
│   ├── mathml2omml / omml-to-latex / ooxml-to-latex   # 公式转换
│   └── pptxgenjs / chart-edit / code-edit / license / openkey
├── office-chat / outlook-chat # Microsoft Office / Outlook 加载项
├── wps-doc / wps-sheet / wps-slide                    # WPS 三件套加载项
├── only-chat                  # OnlyOffice 插件
├── sally-chat / note-chat / excel-formula             # Web 工作台 / 笔记 / 公式
├── desk-chat                  # Electron 桌面客户端（内置 Fastify 本地服务）
├── (legacy) doc-chat / sheet-chat / slide-chat / side-chat   # 历史项目，不再主要维护
├── enterprise-chat            # ⭐ 企业私有部署（Fastify + PostgreSQL + web-admin + Docker）
├── docs/                      # 产品 PRD / 架构 / 部署 / 操作说明书 / 宣传材料
└── (submodules) sally-cdn / pandoc-server / mcp-server / paper-search-mcp
```

> 📦 **开源范围**：多端前端 + `enterprise-chat`（企业服务端）+ `desk-chat`（桌面客户端及本地服务端）。线上 C 端版的后端 `web-chat` / `web-chat-zh` 为官方托管服务，**不包含在本仓库中**。
>
> `sally-cdn`、`pandoc-server` 等辅助服务是独立 git 仓库（submodule），用 `npm run sub:pull | sub:push | sub:status | sub:init` 统一管理。

## 📦 构建与发布

在仓库根目录按平台构建：

```bash
npm run build:office      # Microsoft Office 加载项（build:office-zh 中文版）
npm run build:outlook     # Outlook
npm run build:wps         # WPS 文字 + 表格 + 演示
npm run build:only        # OnlyOffice
npm run build:chat        # sally-chat（Web 工作台）
npm run build:all         # 多平台批量构建

npm run build:enter       # 企业版全套前端（only / outlook / office / wps 三件套）
npm run build:desk        # 桌面端全套前端
npm run build:desk-pack   # 桌面端构建 + Electron 打包（macOS；Windows 见 desk-chat pack:win）
```

企业版 / 桌面版构建产物直接输出到对应服务端的静态目录，随服务端一起打包发布：

- `npm run build:enter` → `enterprise-chat/server/public/<package>/`
- `npm run build:desk` → `desk-chat/server/public/<package>/`

企业私有部署发布：

```bash
cd enterprise-chat/release && ./build.sh 1.0.0   # 构建镜像并导出离线 tar（支持 PLATFORM=linux/arm64）
npm run deploy:enterprise-docker                 # Docker 热更新部署
```

## 🛠️ 技术栈

- **前端**：TypeScript + React 18 + Webpack 5（各平台独立工程）；Tailwind CSS + Less；`react-router-dom` v6 内存路由（适配 iframe 插件场景）；React Context 状态 + `localforage`（IndexedDB）会话持久化；i18next 多语言
- **企业后端**（开源）：Fastify 5 + Sequelize 6 + PostgreSQL 16 + JWT；esbuild 打包；Docker / PM2 部署
- **线上 C 端后端**：Next.js 官方托管服务（`web-chat` / `web-chat-zh`，不开源）
- **管理后台**：Vite + React 18 + Tailwind + shadcn/ui + Recharts
- **协同**：OnlyOffice Document Server（开发者版 Automation API / 企业版插件桥）
- **桌面端**：Electron + 内置 Fastify 服务（SQLite，可切 PostgreSQL）
- **辅助服务**：MCP servers、pandoc-server、paper-search-mcp

## 📚 文档索引

| 文档 | 内容 |
| --- | --- |
| [操作说明书](docs/操作说明书.md) | 四大助手图文操作指南（安装 / 登录 / 模型配置 / 全功能演示） |
| [系统架构图](docs/architecture.md) · [技术架构](docs/architecture-tech.md) · [客户版架构](docs/architecture-customer.md) | 分层架构、调用链路、面向客户的价值架构 |
| [AI Office PRD](docs/AI-Office-PRD.md) | 聊天优先的多人协同产品设计（双写通道 / 权限 / 分享审批） |
| [技术方案](docs/ai-office-tech-design.md) · [文档协作 Agent](docs/ai-office-document-agent.md) | 协同编辑页、presence / lease / 文档会话的实现设计 |
| [OnlyOffice 企业集成](docs/onlyoffice-enterprise-integration.md) | 对接客户已有 OnlyOffice 企业版（插件桥）方案 |
| [企业版 README](enterprise-chat/README.md) · [离线部署手册](enterprise-chat/release/README.md) | 私有部署、环境变量、权限模式、反代建议 |
| [CLAUDE.md](CLAUDE.md) | 面向开发者 / LLM 的全局架构与约定速查 |
| [宣传材料（中文 8 页）](docs/promo-ppt-zh-8pages.md) · [英文 10 页](docs/promo-ppt-en-10pages.md) | 面向企业客户的价值主张与演示 brief |

## 🗺️ 路线图

- [ ] OnlyOffice **DocBuilder** 离线改写通道（当前离线批量走 OfficeCLI），版本链管理
- [ ] presence / SSE / lease 引入 Redis，支持企业版多实例水平扩展
- [ ] 统一消息中心（审批、协作、系统通知）
- [ ] 英文 README 与更多语言文档

欢迎通过 Issue / PR 参与共建。

## 📄 开源许可

本项目基于 [MIT License](LICENSE) 开源。

> ⚠️ 第三方组件许可提示：OnlyOffice Document Server **开发者版**（Automation API）需要向 OnlyOffice 获取有效 `license.lic`；OfficeCLI 等内置技能遵循其各自许可（Apache-2.0 等）。商用集成前请确认相关许可条款。

---

<div align="center">

**SALLY —— 让每一家企业都拥有自己的 AI Office Agent。**

C 端版入口：**[🌐 国际版 www.sally.bot](https://www.sally.bot)** ｜ **[🌏 中国版 sallybot.cn](https://sallybot.cn)**

私有化部署咨询 · 行业 Agent 定制 · MCP 对接企业系统，欢迎通过官网或 Issue 联系我们。

</div>
