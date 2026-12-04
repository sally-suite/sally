<div align="center">

# SALLY

**The agent-powered AI Office suite — chat · co-editing · add-ins · self-hosted**

Your company's own AI coworker — open source, runs on your servers, no per-seat fees.

[![Hosted](https://img.shields.io/badge/Hosted-www.sally.bot-10B981)](https://www.sally.bot)
[![Hosted China](https://img.shields.io/badge/Hosted%20China-sallybot.cn-059669)](https://sallybot.cn)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)
![Platforms](https://img.shields.io/badge/Platforms-Office%20%7C%20WPS%20%7C%20OnlyOffice%20%7C%20Web%20%7C%20Desktop%20%7C%20Mobile-10B981)
![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)

**English** | [简体中文](README.zh-CN.md)

[Website](https://www.sally.bot) · [Editions](#-hosted-vs-self-hosted) · [Quick Start](#-quick-start) · [Self-Hosting](#enterprise-self-hosting-this-repo) · [Docs](#-documentation)

![SALLY Enterprise — one-command Docker deployment on your own network: data stays on-prem · human–AI co-editing · custom agents · local models · admin console & audit logs](docs/images/ai-workspace-en.png)

### 🏢 Self-Hosted for Enterprise (open source · one Docker command)

**[📦 Quick Start · Self-Hosting](#enterprise-self-hosting-this-repo)** ｜ **[📖 Offline Deployment Guide](enterprise-chat/release/README.en.md)** ｜ **[🧭 Editions](#-hosted-vs-self-hosted)**

*One server on your network + one Docker command = an AI workspace, live co-editing with AI as a teammate, and an `/admin` console. Your data never leaves your network.*

*Just trying it out? 👉 Skip the deployment: sign up at **[www.sally.bot](https://www.sally.bot)** (global) / **[sallybot.cn](https://sallybot.cn)** (China), install the Office / WPS / OnlyOffice add-in, and go. See [Quick Start · Individuals](#individuals-hosted-app).*

</div>

---

## 💡 What Is SALLY?

**SALLY is an agent-powered AI Office suite.** The agent doesn't just offer suggestions in a chat window — it **plans the task, calls tools, and reads and writes your documents directly**, so the work actually gets done. One agent core, plugged into every place your team already works:

- 🌐 **Browser (self-hosted)**: an enterprise workspace (projects + agent sessions) that creates, edits, and **batch-processes** docx / xlsx / pptx on the server;
- 👥 **Co-editing page (self-hosted)**: powered by **OnlyOffice** — everyone edits the **same** document live, and the agent joins as a virtual collaborator. **Humans and AI write side by side, without conflicts**;
- 🖥️ **Desktop Office / WPS / OnlyOffice**: AI add-ins inside Word, Excel, PowerPoint, Outlook, the WPS suite, and the OnlyOffice sidebar — reshape the document in front of you in plain language;
- 🏢 **Your intranet**: **one-command Docker deployment**, data stays on-prem, models can point at local LLMs, and IT governs everything from one console.

> In one line: **employees get AI edits inside the Office / WPS they already use, teams co-edit one document with AI in the browser, and IT deploys and governs it all on-prem — one agent, every surface.**

## 🧭 Hosted vs. Self-Hosted

SALLY comes in two editions. **This repository is the self-hosted edition.**

| | Hosted (consumer) | Self-hosted (this repo) |
| --- | --- | --- |
| Built for | Individuals, zero setup | Companies & teams |
| Access | [sally.bot](https://www.sally.bot) / [sallybot.cn](https://sallybot.cn) | One Docker command / offline installer |
| Office add-ins | Office / WPS / OnlyOffice | Same |
| Web workspace + `/admin` | — | ✅ Workspace + admin console |
| Co-editing with AI | — | ✅ OnlyOffice + agent as collaborator |
| Desktop app | Local backend only | Local + switchable cloud projects |
| Mobile app | — | ✅ Cloud projects + relay to your computer |
| Backend | — | ✅ Open source (`enterprise-chat` + `desk-chat`) |
| Data | Vendor cloud | Your own PostgreSQL — stays on-prem |

> 📦 **Open-source scope**: every client frontend (Office / WPS / OnlyOffice add-ins, the web workspace, the mobile app, and more) + `enterprise-chat` (enterprise server + admin console) + `desk-chat` (desktop app and its local server). The hosted consumer backend is a managed service and is not part of this repo.

## 🎯 Why Enterprises Choose SALLY

| The problem | What SALLY does |
| --- | --- |
| SaaS agents send your data off-prem — sensitive content is off-limits | **Private deployment on your network**: one-command Docker or fully offline install; files, chats, and data stay in your own PostgreSQL — **data never leaves the building** |
| Per-seat subscriptions add up, and you get vendor lock-in | **Open source, free, no seat fees**; bring your own models (on-prem Ollama / Qwen or any OpenAI-compatible endpoint), no usage billing |
| Intranet / air-gapped environments can't reach external AI services | Runs fully offline: the offline bundle (image tars + install scripts) is built for servers with no internet |
| Generic agents can't touch real company documents or internal systems | Agent edits real docx · xlsx · pptx in bulk; custom agents + Skills + MCP into ERP / CRM |
| Drafts fly around as email attachments, versions get messy | **OnlyOffice co-editing**: one live document, humans and AI writing side by side, **range locks** for parallel @AI |
| People won't switch away from desktop Office / WPS | **Sidebar add-ins** inside the apps they already use — nothing new to learn |

## 🖥️ One Agent Core, Every Surface

The full capability matrix of the **self-hosted edition** (the hosted edition ships the Office / WPS / OnlyOffice add-ins — see [Editions](#-hosted-vs-self-hosted)):

| Surface | Package | What you get |
| --- | --- | --- |
| Microsoft Office (Word / Excel / PowerPoint) | `office-chat` | Official add-in sidebar: drafting, analysis, slides |
| Microsoft Outlook | `outlook-chat` | Email drafting / summaries, calendar, to-dos, attachments |
| WPS Office (Writer / Spreadsheets / Presentation) | `wps-doc` / `wps-sheet` / `wps-slide` | Native WPS add-ins, same capabilities as Office |
| OnlyOffice | `only-chat` | Sidebar plugin; desktop & self-hosted Document Server |
| Browser workspace | `sally-chat` | Projects + agent sessions + batch processing + co-editing |
| Desktop app | `desk-chat` | Electron (Win / macOS / Linux), local + cloud projects |
| Mobile app (iOS / Android) | `mobile-app` | Capacitor shell: cloud projects + relay to your computer |
| Enterprise server | `enterprise-chat` | Fastify + PostgreSQL + admin console, Docker deploy |

Every surface shares [`packages/chat-list`](packages/chat-list), a platform-agnostic core (UI + agents + tools + state + API contracts). **Build a feature once, ship it everywhere.**

## ✨ Core Capabilities

### 📄 Four assistants, right in your sidebar (Office / WPS / OnlyOffice)

Work in plain language from the sidebar of your office app — the AI reads and writes the document you have open:

| Assistant | What it does |
| --- | --- |
| **Document** (Word / WPS Writer) | Outlines & full drafts (tables and charts included), polish / expand / translate selection, apply styles; **track-changes** keeps edits reviewable |
| **Spreadsheet** (Excel / WPS Spreadsheets) | Analysis & insights, formula generation & explanation, auto-inserted charts, sort & dedupe, summary reports |
| **Slides** (PowerPoint / WPS Presentation) | Reference doc → deck: outline first, then full slides with imagery; page edits & whole-deck polish |
| **Email** (Outlook) | Draft / reply / summarize, semantic search, to-dos into Microsoft To Do, calendar events, attachment reading |

> 💡 **Want to see it in action?** Sign up at [www.sally.bot](https://www.sally.bot) (global) or [sallybot.cn](https://sallybot.cn) (China), install the Office / WPS / OnlyOffice add-in, and let the agent edit from the sidebar.

### 👥 Live co-editing: humans + AI on the same document (self-hosted)

This is what sets SALLY apart from a typical AI add-in — **people and agents are both collaborators, editing one shared document**:

- **Everyone on the same page**: real-time multi-user editing through OnlyOffice — no copies, no manual merges;
- **AI as a virtual collaborator**: `@AI` in the document's dedicated chat — the agent's edits **sync to everyone live**;
- **Parallel edits without conflicts**: server-side **range locks** arbitrate (paragraphs in Word, cell ranges in Excel, slides in PPT). Non-overlapping @AI requests run in parallel; overlapping ones queue automatically;
- **AI never clobbers human edits**: while anyone is online, offline bulk rewrites are blocked;
- **Every document has its own thread**: chat, edit, and direct the AI in one place; messages sync across devices, so reviews are traceable;
- **Safe sharing**: share links open a read-only preview; guests must **request access** and get owner approval to edit — and only see that document's thread. Access can be revoked anytime;
- **Batch work while nobody's online**: from the main workspace, agent sessions create / normalize / restructure files in bulk — template filling, mass document generation, and more.

### 🌐 The browser workspace (self-hosted)

- **Project workspaces**: organize files by project; upload, preview, and manage docx · xlsx · pptx · pdf and more;
- **Server-side agent loop**: agents run file tools and **Python** inside a server sandbox — batch jobs never tie up an employee's laptop;
- **Project collaboration**: owners invite members or approve join requests; the team shares one workspace;
- **One click into co-editing**: hit "Edit" on any file to open the OnlyOffice co-editing page — the same files the desktop add-ins work on.

### 📱 The mobile app (iOS / Android)

The phone app is a thin native shell (Capacitor) over the same `sally-chat` chat core — one base URL, two kinds of projects:

- **Enterprise cloud projects**: sign in to your enterprise server directly and use projects, agents, and files from the phone;
- **Your own computer ("My Computer")**: the desktop app connects out to the enterprise server, so the phone can reach a desktop with **no public IP** — messages, agent runs, and file previews run on that machine and stream back;
- **No new security boundary**: the desktop only connects out; all phone traffic goes through the enterprise server (enable "allow mobile control" in the desktop's relay settings; sign both into the same enterprise account).

### 🤖 Agents you can shape (not a canned chatbot)

- **Custom agents**: configure names, persona instructions, and available tools; switch between agents with `@mention`; admins manage them centrally;
- **Skills**: reusable workflows (`SKILL.md`) — install from the skill marketplace, or save what worked in a chat as a long-lived skill;
- **MCP gateway**: connect ERP / CRM / knowledge bases and other internal systems over MCP; users can add their own MCP servers too;
- **Controlled execution**: three shell / file permission tiers — **read-only / workspace-write / full-access**. Full-access is off by default and only unlocks when an admin enables it *and* the Linux Landlock sandbox is available; otherwise it falls back to per-command approval.

### 🏢 Enterprise-grade deployment & governance

- **One-command deployment**: Docker Compose (app + PostgreSQL + OnlyOffice) brings everything up; a **fully offline bundle** (image tars + `install.sh`) installs on air-gapped servers with no internet and no source code, with upgrade / backup / uninstall scripts included;
- **Data stays on-prem**: files, conversations, and user data live in your own PostgreSQL and data volumes; the model gateway speaks OpenAI-compatible APIs, DeepSeek, Qwen, SiliconFlow, and **local models such as Ollama on your intranet**;
- **Admin console** (`/admin`): users, global model configuration, agents / skills / MCP / tools, audit logs, site settings, and OnlyOffice integration;
- **Bring your own OnlyOffice**: already running Document Server? Connect it directly (plugin-bridge mode), or use the bundled Developer Edition — switch in the admin console anytime;
- **Production-ready**: JWT auth, Nginx HTTPS reverse proxy with SSE streaming, and database migrations guarded by advisory locks for multi-instance / rolling deploys.

## 🚀 Quick Start

### Enterprise: self-hosting (this repo)

You get the full stack: enterprise workspace + `/admin` console, OnlyOffice co-editing with AI, Office / WPS / OnlyOffice add-ins, and a desktop app that switches between local and cloud projects.

**Start here — one doc covers online Docker and offline bundles:**

📖 **[Enterprise README (English)](enterprise-chat/README.en.md)** · [企业版 README（中文）](enterprise-chat/README.md)

**Online** (Docker Hub reachable) — run the published image (recommended):

```bash
cd enterprise-chat
cp .env.example .env          # set POSTGRES_PASSWORD / JWT_SECRET / ADMIN_EMAILS / ADMIN_PASSWORD
docker compose pull
docker compose up -d --no-build
```

Entries: portal `/` · docs `/docs/` · workspace `/chat` · admin `/admin`.

**Build from source**: run `npm run build:enter` at the repo root first, then `docker compose up -d --build` in `enterprise-chat/` (add `-f docker-compose.onlyoffice.yml` for co-editing).

**Air-gapped** (no registry): unpack `sally-enterprise-release-v*.tar.gz`, `cd release`, run `./install.sh` — four image tars, no pull.

The published image is [sallysuite/sally-enterprise](https://hub.docker.com/r/sallysuite/sally-enterprise) (`linux/amd64`). Always keep `--no-build`: the compose file also has a `build:` section, so without it Compose falls back to a source build.

Workspace: `http://<server>:3000` · Admin: `http://<server>:3000/admin` · OnlyOffice: port `8000` when the overlay is enabled.

Deeper detail: [Offline Deployment Guide](enterprise-chat/release/README.en.md) · [OnlyOffice Docker](enterprise-chat/docs/ONLYOFFICE-DOCKER.en.md).

> Keep inference on-prem too: point an OpenAI-compatible endpoint at Ollama / Qwen or any private model in the admin console — **neither your data nor your prompts ever leave the building**.

### Individuals: hosted app

No deployment needed. Sign up at **[www.sally.bot](https://www.sally.bot)** (global) or **[sallybot.cn](https://sallybot.cn)** (China), then install the SALLY add-in in the office app you already use:

| Platform | How to install |
| --- | --- |
| Microsoft Office | Word / Excel / PowerPoint → **Add-ins** → **More Add-ins** → search **SALLY**; or the [install page](https://sallybot.cn/install/office) |
| WPS Office | Pick your app on the [WPS install page](https://sallybot.cn/install/wps) |
| OnlyOffice | The [OnlyOffice install page](https://sallybot.cn/install/onlyoffice) |

After installing, click **Sally** in the ribbon to open the sidebar, sign in, pick a model, and start chatting.

> The enterprise workspace, batch processing, admin console, and live co-editing are part of the **self-hosted edition** above.

### Developers: run it locally

Requirements: **Node.js (LTS) + npm**. This repo is a **monorepo** (npm workspaces under `packages/*`).

```bash
git clone https://github.com/sally-suite/sally.git && cd sally
npm install

# Develop a platform (office-chat shown here)
cd office-chat
npm install
npm run dev               # webpack dev server, port 3001 by default

# Local debugging in Microsoft Office (manifest.xml sideload)
npm run start:desktop     # or start:web
```

Set `MOCK=true` to develop the frontend offline against mock APIs (`_share/api/*.mock.ts`). For enterprise server / admin console development, see [enterprise-chat/README.en.md](enterprise-chat/README.en.md).

## 🏗️ Architecture

**One agent core, many hosts; this repo open-sources both the enterprise and desktop backends.**

```mermaid
flowchart TB
    subgraph Clients["Clients"]
        P1["Office / WPS / OnlyOffice add-ins<br/>edit the open document from the sidebar"]
        P2["Browser workspace<br/>agent + batch file processing"]
        P3["Co-editing page<br/>OnlyOffice: many people + AI, one document"]
        P4["Desktop app (Electron)"]
        P5["Mobile app (iOS / Android)<br/>cloud projects + your computer via relay"]
    end

    subgraph Core["packages/chat-list — platform-agnostic agent core"]
        C1["Chat UI · agent plugins · tool calls<br/>custom agents · Skills · MCP · session state"]
    end

    subgraph HostAPI["Host APIs per platform (_share/api/*, injected via Webpack alias)"]
        H1["Office.js / WPS JSAPI / OnlyOffice API"]
    end

    subgraph Backend["Open-source backends (this repo)"]
        B2["enterprise-chat (Fastify + PostgreSQL)<br/>agent loop · range leases · document threads<br/>/admin console · audit · shell sandbox"]
        B3["desk-chat local server (Fastify + SQLite)<br/>desktop local mode, switchable to cloud"]
    end

    LLM["LLMs: OpenAI / DeepSeek / Qwen / on-prem Ollama …"]
    DS["OnlyOffice Document Server<br/>(bundled Developer Edition or your own)"]

    Clients --> Core --> HostAPI
    Core -->|"REST + SSE streaming"| B2
    Core -->|"REST + SSE streaming"| B3
    B2 --> LLM
    B3 --> LLM
    B2 <--> DS
    P3 <--> DS
```

> The hosted edition ([www.sally.bot](https://www.sally.bot) / [sallybot.cn](https://sallybot.cn)) runs on a managed backend (not open source); its frontend agent core is the same one in this repo.

Key design decisions:

- **The docType quartet**: every document type maps to `apps/<docType>` (rendering entry) + `plugins/<docType>` (agent) + `tools/<docType>` (tools) + `_share/api/<docType>.ts` (host contract implementation) — add all four and you have a new platform;
- **Contract-driven**: the core depends only on the `types/api/*` interfaces; each platform injects its implementation via Webpack aliases, so the core has zero platform branches;
- **Server-side arbitration**: presence state, range leases, and document-thread broadcasts all live on the enterprise server; clients only report and consume.

## 📁 Repository Layout

```
sally/
├── packages/                  # npm workspaces core packages
│   ├── chat-list/             # ⭐ platform-agnostic core: apps / pages / components / plugins (agents)
│   │                          #    store / service / tools / types/api (contracts) / locales
│   ├── mathml2omml / omml-to-latex / ooxml-to-latex   # equation conversion
│   └── pptxgenjs / chart-edit / code-edit / license / openkey
├── office-chat / outlook-chat # Microsoft Office / Outlook add-ins
├── wps-doc / wps-sheet / wps-slide                    # WPS Writer / Spreadsheets / Presentation add-ins
├── only-chat                  # OnlyOffice plugin
├── sally-chat                 # web workspace
├── desk-chat                  # Electron desktop app (built-in Fastify local server)
├── mobile-app                 # Capacitor iOS / Android shell for the sally-chat mobile build (cloud + My Computer via relay)
├── (legacy) side-chat         # historical project, no longer actively maintained
└── enterprise-chat            # ⭐ self-hosted enterprise edition (Fastify + PostgreSQL + web-admin + Docker)
```

## 📦 Build and Release

Build per platform from the repo root:

```bash
npm run build:office      # Microsoft Office add-in (Chinese UI: build:office-zh)
npm run build:outlook     # Outlook
npm run build:wps         # WPS Writer + Spreadsheets + Presentation
npm run build:only        # OnlyOffice
npm run build:chat        # sally-chat (web workspace)

npm run build:enter       # all enterprise frontends (sally-chat /chat + only / outlook / office / wps)
npm run build:desk        # all desktop frontends
npm run build:desk-pack   # desktop build + Electron packaging (macOS; Windows: desk-chat pack:win)

npm run build:mobile      # sally-chat mobile variant → mobile-app/www
cd mobile-app && npm install && npm run build:android   # or build:ios / sync + open:ios / open:android
```

Enterprise / desktop builds output straight into each server's static directory and ship together with the server:

- `npm run build:enter` → `enterprise-chat/server/public/<package>/`
- `npm run build:desk` → `desk-chat/server/public/<package>/`

Cutting an enterprise release:

```bash
cd enterprise-chat && npm run build:amd64 -- 1.0.0   # four offline image tars + release tar.gz (arm64: PROFILE=arm64)
```

Hot-update a **running** container (no image rebuild), from repo root:

```bash
npm run deploy:enterprise-docker                      # full: sync default public + server bundle (no build; build locally first)
npm run deploy:enter-docker -- office-chat            # copy one built folder under server/public/
DEPLOY_SERVER_ONLY=1 npm run deploy:enter-docker      # update dist/bundle.js only (not full server tree)
```

## 🛠️ Tech Stack

- **Frontend**: TypeScript + React 18 + Webpack 5 (one project per platform); Tailwind CSS + Less; `react-router-dom` v6 memory routing (iframe-friendly for add-ins); React Context state + `localforage` (IndexedDB) session persistence; i18next localization
- **Enterprise backend** (open source): Fastify 5 + Sequelize 6 + PostgreSQL 16 + JWT; esbuild bundling; Docker / PM2 deployment
- **Hosted consumer backend**: managed Next.js service (not open source)
- **Admin console**: Vite + React 18 + Tailwind + shadcn/ui + Recharts
- **Co-editing**: OnlyOffice Document Server (Developer Edition Automation API / enterprise plugin bridge)
- **Desktop**: Electron + built-in Fastify server (SQLite, switchable to PostgreSQL)
- **Mobile**: Capacitor 6 (iOS / Android) around the `sally-chat` `.mobile` build; direct HTTPS to the enterprise server, desktop projects routed through the enterprise relay tunnel

## 📚 Documentation

| Doc (English) | Covers |
| --- | --- |
| [Enterprise README](enterprise-chat/README.en.md) | Self-hosting, environment variables, permission modes, admin console, reverse-proxy tips |
| Runtime docs at `/docs/` (source: `enterprise-chat/docs-site/`) | Deployment, operations, integrations (VitePress) |
| [Offline Deployment Guide](enterprise-chat/release/README.en.md) | Air-gapped install, image export, upgrade / backup / uninstall, FAQ |
| [OnlyOffice Docker Guide](enterprise-chat/docs/ONLYOFFICE-DOCKER.en.md) | Bundled Developer Edition, license, JWT, plugin bridge, connectivity checks |

## 🗺️ Roadmap

> The roadmap focuses on three things: multi-instance production readiness, trustworthy document assets, and enterprise integration.

**Scale & production readiness**

- [ ] Move the collaboration path to Redis: presence, document SSE fan-out, range leases, and OnlyOffice file tokens (the agent-loop Redis run bus already ships; with `REDIS_URL` unset everything degrades gracefully to single-instance) — completing full horizontal scaling
- [ ] Usage & cost governance: cost reports, quotas, and overage alerts on top of the existing `usage_logs` (per user / model / agent / tokens / latency)

**Trustworthy document assets**

- [ ] Document version chain & rollback: automatic snapshots before AI writes plus OnlyOffice forcesave versions, every change attributed (human vs. AI), with diffing and one-click rollback

**Collaboration & enterprise integration**

- [ ] Chat-ops notification channels: Slack / DingTalk / WeCom / Feishu webhooks (in-app inbox and email already ship; the dispatcher's pluggable channel architecture means new channels need zero schema changes)
- [ ] SSO / directory integration: OIDC / OAuth2 / LDAP against your corporate identity provider

**Ecosystem**

- [ ] Industry skill packs and MCP integration examples (ERP / CRM / knowledge bases) for the skill marketplace

Issues and PRs welcome.

## 📄 License

Released under the [GNU General Public License v3.0 or later](LICENSE) (GPL-3.0-or-later). Bundled third-party components (npm packages, vendored assets such as KaTeX/MathLive, etc.) remain under their respective licenses.

> ⚠️ Third-party licensing: OnlyOffice Document Server **Developer Edition** (Automation API) requires a valid `license.lic` from OnlyOffice; bundled skills follow their own licenses (Apache-2.0, etc.). Review the relevant terms before commercial integration.

---

<div align="center">

**SALLY — every company deserves its own AI Office agent.**

Hosted apps: **[🌐 Global · www.sally.bot](https://www.sally.bot)** ｜ **[🌏 China · sallybot.cn](https://sallybot.cn)**

Self-hosting help · industry-specific agents · MCP integrations — reach us through the website or open an issue.

</div>
