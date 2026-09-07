# SALLY SUITE

**SALLY SUITE** is a collection of Agent-driven office copilots. It brings chat-based AI Agent interaction into Word, Excel, PowerPoint, Outlook, WPS, OnlyOffice, Google Workspace (Apps Script) and a Chrome extension, letting you operate documents, spreadsheets, slides and emails with natural language.

> **SALLY SUITE** 是一套 Agent 驱动的办公副驾（Copilot）集合，把聊天式 Agent 交互内嵌到 Microsoft Office、WPS、OnlyOffice、Google Workspace 等宿主环境中，用自然语言即可操作文档 / 表格 / 幻灯片 / 邮件。架构上与 Web 系统无缝集成，为 Web 环境提供基于 Agent 的应用体验。

---

## ✨ Features

- **Multi-host support** — Microsoft Office (Word / Excel / PowerPoint / Outlook / OneNote), WPS (Doc / Sheet / Slide), OnlyOffice, Google Workspace, Chrome extension, desktop apps.
- **Agent-based interaction** — pluggable chat agents (`IChatPlugin`) per document type, with tool/function calling.
- **Streaming LLM chat** — model proxy backend with streaming responses, multi-provider support.
- **Rich document capabilities** — formula conversion (MathML ↔ OMML ↔ LaTeX), OOXML/POC generation, charts, infographics, paper search, Python editor, and more.
- **i18n** — zh-CN / zh-TW / en-US and more.

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│  Host projects (office-chat / wps-doc / only-chat / ...)    │
│  Each implements its own host API (_share/api/*)            │
│  Webpack alias maps "chat-list" and "@api" per platform     │
├─────────────────────────────────────────────────────────────┤
│  packages/chat-list — platform-agnostic core                │
│  (UI + Agent logic + state + API contracts + tools)         │
├─────────────────────────────────────────────────────────────┤
│  web-chat (git submodule) — Next.js backend hosted on       │
│  Vercel: model proxy, auth, sessions, files, agent APIs     │
└─────────────────────────────────────────────────────────────┘
```

## 📁 Repository Layout

This is a **monorepo** using npm workspaces (`packages/*`) plus git submodules for backend/deployment repos.

**Core packages (`packages/`)**

| Package | Description |
| --- | --- |
| `chat-list` | Platform-agnostic core: apps (render entries), pages, components, plugins (agents), store, service, tools, API type contracts |
| `mathml2omml`, `omml-to-latex`, `ooxml-to-latex` | Formula / OOXML conversion utilities |
| `pptxgenjs`, `chart-edit`, `code-edit`, `license`, `openkey` | Other capability packages |

**Host platform projects** (each an independent webpack project):

| Project | Platform |
| --- | --- |
| `office-chat` | Microsoft Office Add-in (Word / Excel / PowerPoint / OneNote) |
| `outlook-chat` | Outlook mail add-in |
| `wps-doc` / `wps-sheet` / `wps-slide` | WPS suite |
| `only-chat` | OnlyOffice |
| `doc-chat` / `sheet-chat` / `slide-chat` | Google Workspace (Apps Script, deployed via clasp) |
| `sally-chat`, `side-chat`, `note-chat`, `excel-formula`, `desk-chat` | Other forms: web chat, browser side panel, notes, formula helper, desktop |

**Git submodules (backend / deployment):** `web-chat` (Next.js API + static hosting on Vercel), `web-chat-zh`, `sally-cdn`, `pandoc-server`, `mcp-server`, `paper-search-mcp`.

## 🚀 Getting Started

Requirements: **Node.js** (LTS) and **npm**.

```bash
# install
npm install

# develop a specific platform (e.g. office-chat)
cd office-chat
npm install
npm run dev          # webpack dev server (default port 3001)
```

For Microsoft Office local debugging, `office-chat` supports sideloading via `manifest.xml` (uses `office-addin-debugging`):

```bash
npm run start:desktop   # or start:web
```

Set `MOCK=true` to run against mock API implementations (`_share/api/*.mock.ts`).

## 📦 Build & Release

Build a single platform from the repo root:

```bash
npm run build:office      # Microsoft Office add-in
npm run build:outlook     # Outlook
npm run build:wps         # WPS doc + sheet + slide
npm run build:doc         # Google Docs (Apps Script)
npm run build:sheet       # Google Sheets
npm run build:slide       # Google Slides
npm run build:chat        # sally-chat (web)
npm run build:all         # everything
```

Release pipelines copy build output into `web-chat/public/<package>/`, which is then served by the Next.js backend deployed on Vercel. Typical push scripts:

```bash
npm run push:office       # build office + push web-chat + commit code
npm run push:wps
npm run push:all
npm run push:cdn          # commit & push sally-cdn submodule
```

Google Apps Script targets can be deployed with clasp:

```bash
npm run release:google
```

> Note: `web-chat`, `sally-cdn`, etc. are independent git repositories (submodules) — commit and push them separately from the main repo. Use `npm run sub:pull | sub:push | sub:status | sub:init` to manage submodules.

## 🛠️ Tech Stack

- **TypeScript + React 18** UI
- **Webpack 5** per-platform builds, output published to CDN (`https://www.sally.bot/...`) with content hashing
- **Tailwind CSS** + Less, `react-router-dom` v6 (in-memory router, suited for iframe-embedded plugins)
- **React Context** for state, `localforage` (IndexedDB) for session persistence
- Backend: **Next.js** on Vercel (model proxy, auth, sessions, files, agents), plus MCP servers
