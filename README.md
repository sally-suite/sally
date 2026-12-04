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

**SALLY is a full-stack, agent-powered AI Office suite.** The agent doesn't just offer suggestions in a chat window — it **plans the task, calls tools, and reads and writes your documents directly**, so the work actually gets done. One agent core, plugged into every place your team already works:

- 🌐 **Browser (self-hosted)**: an enterprise workspace (projects + agent sessions) that creates, edits, and **batch-processes** docx / xlsx / pptx on the server through **OfficeCLI**;
- 👥 **Co-editing page (self-hosted)**: powered by **OnlyOffice** — everyone edits the **same** document live, and the agent joins as a virtual collaborator. **Humans and AI write side by side, without conflicts**;
- 🖥️ **Desktop Office / WPS / OnlyOffice**: AI add-ins inside Word, Excel, PowerPoint, Outlook, the WPS suite, and the OnlyOffice sidebar — reshape the document in front of you in plain language;
- 🏢 **Your intranet**: **one-command Docker deployment**, data stays on-prem, models can point at local LLMs, and IT governs everything from one console.

> In one line: **employees get AI edits inside the Office / WPS they already use, teams co-edit one document with AI in the browser, and IT deploys and governs it all on-prem — one agent, every surface.**

## 🧭 Hosted vs. Self-Hosted

SALLY comes in two editions. **This repository is the self-hosted edition.**

| | Hosted (consumer) | Self-hosted (open source, this repo) |
| --- | --- | --- |
| Built for | Individuals — zero setup | Companies & teams — your own network |
| Access | [www.sally.bot](https://www.sally.bot) (global) / [sallybot.cn](https://sallybot.cn) (China) | One Docker command / offline installer |
| Office add-ins | Office / WPS / OnlyOffice | Office / WPS / OnlyOffice |
| Web workspace | — (no enterprise workspace / OfficeCLI) | Enterprise workspace + **`/admin` console** (users / models / agents / audit) |
| Live co-editing with AI | — | OnlyOffice multi-user editing + the agent as a collaborator |
| Desktop app | Local backend | **Local backend + switchable cloud projects** |
| Mobile app (iOS / Android) | — | **Cloud projects + remote control of your computer via relay** |
| Backend | — | `enterprise-chat` + `desk-chat` (**open source**) |
| Data storage | Vendor cloud | Your own PostgreSQL / data volumes — **data stays on-prem** |

> 📦 **Open-source scope**: every client frontend (Office / WPS / OnlyOffice add-ins, the web workspace, the mobile app, and more) + `enterprise-chat` (enterprise server + admin console) + `desk-chat` (desktop app and its local server). The hosted consumer backend is a managed service and is not part of this repo.

## 🎯 Why Enterprises Choose SALLY

| The problem | What SALLY does |
| --- | --- |
| Generic chatbots can't touch layout, formulas, or charts — you end up reformatting everything by hand | The agent works on **real Office files**: OfficeCLI / Python create and edit docx · xlsx · pptx in bulk on the server, formatting intact |
| One draft, five reviewers — attachments fly around email and versions get merged by hand | **OnlyOffice co-editing**: everyone edits the same live document; AI edits flow through the same collab channel, and **range locks** let several people @AI in parallel without conflicts |
| People live in desktop Office / WPS and won't switch tools | **AI add-ins** sit in the sidebar of the apps they already use — select text, then polish / rewrite / translate. Nothing new to learn |
| Sensitive data can't leave the building | **One-command / offline Docker deployment**, local PostgreSQL, and models pointing at on-prem Ollama / Qwen or any OpenAI-compatible endpoint |
| AI tools are a black box — no control, no audit trail | One console for users / models / agents / skills / MCP, end-to-end **audit logs**, three shell permission tiers + Landlock sandboxing |
| Off-the-shelf assistants don't know your business | **Custom agents**: persona instructions, reusable Skills, and MCP connections into ERP / CRM and other internal systems |

## 🖥️ One Agent Core, Every Surface

The full capability matrix of the **self-hosted edition** (the hosted edition ships the Office / WPS / OnlyOffice add-ins — see [Editions](#-hosted-vs-self-hosted)):

| Surface | Package | What you get |
| --- | --- | --- |
| Microsoft Office (Word / Excel / PowerPoint) | `office-chat` | Official add-in sidebar: drafting, spreadsheet analysis, slide generation |
| Microsoft Outlook | `outlook-chat` | Email drafting / replies / summaries / search, calendar, to-dos, attachment reading |
| WPS Office (Writer / Spreadsheets / Presentation) | `wps-doc` / `wps-sheet` / `wps-slide` | Native WPS add-ins, same capabilities as the Office edition |
| OnlyOffice | `only-chat` | Sidebar plugin; works with desktop and self-hosted Document Server |
| Browser workspace | `sally-chat` | Project workspaces + agent sessions + OfficeCLI batch processing + OnlyOffice co-editing |
| Desktop app | `desk-chat` | Electron (Windows / macOS / Linux), local backend with switchable cloud projects |
| Mobile app (iOS / Android) | `mobile-app` | Capacitor shell over the `sally-chat` mobile build: enterprise cloud projects + your own computer through the server relay |
| Enterprise server | `enterprise-chat` | Fastify + PostgreSQL + admin console, one-command / offline Docker deployment |

Every surface shares [`packages/chat-list`](packages/chat-list), a platform-agnostic core (UI + agents + tools + state + API contracts). **Build a feature once, ship it everywhere.**

## ✨ Core Capabilities

### 📄 Four assistants, right in your sidebar (Office / WPS / OnlyOffice)

Work in plain language from the sidebar of your office app — the AI reads and writes the document you have open:

| Assistant | What it does |
| --- | --- |
| **Document assistant** (Word / WPS Writer) | Outlines and full drafts from a topic (tables and charts included), polish / expand / translate selected paragraphs, insert summaries, apply styles; **track-changes mode** keeps every edit reviewable |
| **Spreadsheet assistant** (Excel / WPS Spreadsheets) | Analysis and insights, formula generation and explanation, auto-inserted charts, sorting and dedupe, summary reports |
| **Slide assistant** (PowerPoint / WPS Presentation) | Turn a reference document into a deck: outline first, then full slides with imagery, page-level edits and whole-deck polish |
| **Email assistant** (Outlook) | Draft / reply / summarize, semantic search, extract to-dos into Microsoft To Do, create calendar events, auto-triage, read and summarize Word / PDF attachments |

> 💡 **Want to see it in action?** Sign up at [www.sally.bot](https://www.sally.bot) (global) or [sallybot.cn](https://sallybot.cn) (China), install the Office / WPS / OnlyOffice add-in, and let the agent edit from the sidebar.

### 👥 Live co-editing: humans + AI on the same document (self-hosted)

This is what sets SALLY apart from a typical AI add-in — **people and agents are both collaborators, editing one shared document**:

- **Everyone on the same page**: real-time multi-user editing through OnlyOffice's native collab stream — no copies, no manual merges;
- **AI as a virtual collaborator**: `@AI` in the document's dedicated chat; the agent's edits go through the editor and **sync to everyone live** via the collab stream;
- **Parallel edits without conflicts**: server-side **range leases** arbitrate — paragraphs / table anchors in Word, A1 ranges in Excel, slides in PowerPoint. Non-overlapping @AI requests run in parallel; overlapping ones queue automatically;
- **Presence state machine**: `IDLE / ONLINE_EDITING` plus an editor count — while anyone is online, offline bulk rewrites are blocked, so AI can never clobber human edits;
- **A paper trail per document**: each document has its own chat thread — discuss, edit, and direct the AI in one place; messages are persisted and synced across devices, so reviews are traceable;
- **Safe sharing**: share links open a read-only preview; guests **request access → the owner approves** before editing, and even then they only see that document's thread, never the rest of the project. Access is revocable at any time;
- **Batch work while nobody's online**: from the main workspace, agent sessions use **OfficeCLI** to create / normalize / restructure files in bulk — template filling, mass document generation, and more.

### 🌐 The browser workspace (self-hosted)

- **Project workspaces**: organize files by project; upload, preview, and manage docx · xlsx · pptx · pdf and more;
- **Server-side agent loop**: agents run file tools, **OfficeCLI**, and **Python** inside a server sandbox — batch jobs never tie up an employee's laptop;
- **Project collaboration**: owners invite members or approve join requests; the team shares one workspace;
- **One click into co-editing**: hit "Edit" on any file to open the OnlyOffice co-editing page — the same files the desktop add-ins work on.

### 📱 The mobile app (iOS / Android)

The phone app is a thin native shell (Capacitor) over the same `sally-chat` chat core — one base URL, two kinds of projects:

- **Enterprise cloud projects**: sign in to your enterprise server directly and use projects, agents, and files from the phone;
- **Your own computer ("My Computer")**: the desktop app keeps an outbound WSS tunnel to the enterprise server, so the phone can reach a desktop that has **no public IP** — messages, agent runs, and file previews execute on the machine and stream back to the phone;
- **No new security boundary**: the desktop only makes outbound connections; all phone traffic goes to the enterprise server (enable "allow mobile control" in the desktop app's relay settings and sign both sides into the same enterprise account).

### 🤖 Agents you can shape (not a canned chatbot)

- **Custom agents**: configure names, persona instructions, and available tools; switch between agents with `@mention`; admins manage them centrally;
- **Skills**: reusable workflows (`SKILL.md`), installable from the skill marketplace — or distill what worked in a conversation into a long-lived skill;
- **MCP gateway**: connect ERP / CRM / knowledge bases and other internal systems over MCP; users can add their own MCP servers too;
- **Controlled execution**: three shell / file permission tiers — **read-only / workspace-write / full-access**. Full-access is off by default and only unlocks when an admin explicitly enables it *and* the Linux Landlock sandbox is available; otherwise it falls back to per-command approval. Safe by default.

### 🏢 Enterprise-grade deployment & governance

- **One-command deployment**: Docker Compose (app + PostgreSQL + OnlyOffice) brings everything up; a **fully offline bundle** (image tars + `install.sh`) installs on air-gapped servers with no internet and no source code, with upgrade / backup / uninstall scripts included;
- **Data stays on-prem**: files, conversations, and user data live in your own PostgreSQL and data volumes; the model gateway speaks OpenAI-compatible APIs, DeepSeek, Qwen, SiliconFlow, and **local models such as Ollama on your intranet**;
- **Admin console** (`/admin`): users, global model configuration, agents / skills / MCP / tools, audit logs, site settings, and OnlyOffice integration;
- **Bring your own OnlyOffice**: already running Document Server? Connect it directly (plugin-bridge mode), or use the bundled Developer Edition — switch visually in the admin console, effective immediately;
- **Production-ready**: JWT auth, Nginx HTTPS reverse proxy with SSE streaming, and database migrations guarded by advisory locks for multi-instance / rolling deploys.

## 🚀 Quick Start

### Enterprise: self-hosting (this repo)

You get the full stack: enterprise workspace + `/admin` console, OnlyOffice co-editing with AI, Office / WPS / OnlyOffice add-ins, and a desktop app that switches between local and cloud projects.

**Start here — one doc covers online Docker and offline bundles:**

📖 **[enterprise-chat/README.md](enterprise-chat/README.md)**（中文）· **[README.en.md](enterprise-chat/README.en.md)**（English）

| Your environment | What to run |
| --- | --- |
| **Online** (Docker Hub reachable), run the published image (recommended) | `cd enterprise-chat` → `cp .env.example .env` → `docker compose pull` → `docker compose up -d --no-build` → portal `/`, docs `/docs/`, chat `/chat`, admin `/admin` |
| **Online**, build from source | Repo root: `npm run build:enter` first → `cd enterprise-chat` → `docker compose up -d --build` (add `-f docker-compose.onlyoffice.yml` if needed) |
| **Air-gapped** (no registry) | Unpack `sally-enterprise-release-v*.tar.gz` → `cd release` → `./install.sh` (four image tars, no pull) |

The published image is [sallysuite/sally-enterprise](https://hub.docker.com/r/sallysuite/sally-enterprise) (`linux/amd64`). Always keep `--no-build`: the compose file also has a `build:` section, so without it Compose falls back to a source build.

Workspace: `http://<server>:3000` · Admin: `http://<server>:3000/admin` · OnlyOffice: port `8000` when the overlay is enabled.

Deeper detail: [Offline Deployment Guide](enterprise-chat/release/README.en.md) · [OnlyOffice Docker](enterprise-chat/docs/ONLYOFFICE-DOCKER.en.md).

> Keep inference on-prem too: point an OpenAI-compatible endpoint at Ollama / Qwen or any private model in the admin console — **neither your data nor your prompts ever leave the building**.

### Individuals: hosted app

No deployment needed. Sign up at **[www.sally.bot](https://www.sally.bot)** (global) or **[sallybot.cn](https://sallybot.cn)** (China), then install the SALLY add-in in the office app you already use:

| Platform | How to install |
| --- | --- |
| Microsoft Office | Open Word / Excel / PowerPoint → **Add-ins** → **More Add-ins** → search for **SALLY**; or visit the [install page](https://sallybot.cn/install/office) |
| WPS Office | Open the [WPS install page](https://sallybot.cn/install/wps) and pick your app |
| OnlyOffice | Open the [OnlyOffice install page](https://sallybot.cn/install/onlyoffice) |

After installing, click **Sally** in the ribbon to open the sidebar, sign in, pick a model, and start chatting.

> The enterprise workspace, OfficeCLI batch processing, admin console, and live co-editing are part of the **self-hosted edition** above.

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
        P2["Browser workspace<br/>agent + OfficeCLI batch processing"]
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

> 📦 **Open-source scope**: all client frontends + `enterprise-chat` (enterprise server) + `desk-chat` (desktop app and local server). The hosted consumer backend is a managed service and is **not included in this repo**.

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

| Doc (English) | 简体中文 | Covers |
| --- | --- | --- |
| [Enterprise README](enterprise-chat/README.en.md) | [企业版 README](enterprise-chat/README.md) | Self-hosting, environment variables, permission modes, admin console, reverse-proxy tips |
| Runtime docs at `/docs/` (source: `enterprise-chat/docs-site/`) | — | Deployment, operations, integrations (VitePress) |
| [Offline Deployment Guide](enterprise-chat/release/README.en.md) | [离线部署手册](enterprise-chat/release/README.md) | Air-gapped install, image export, upgrade / backup / uninstall, FAQ |
| [OnlyOffice Docker Guide](enterprise-chat/docs/ONLYOFFICE-DOCKER.en.md) | [OnlyOffice Docker 说明](enterprise-chat/docs/ONLYOFFICE-DOCKER.md) | Bundled Developer Edition, license, JWT, plugin bridge, connectivity checks |

## 🗺️ Roadmap

> Scope note: offline batch rewriting goes through **OfficeCLI** only — we are **not** adding a DocBuilder channel. The roadmap focuses on three things: multi-instance production readiness, trustworthy document assets, and enterprise integration.

**Scale & production readiness**

- [ ] Move the collaboration path to Redis: presence, document SSE fan-out, range leases, and OnlyOffice file tokens (the agent-loop Redis run bus already ships; with `REDIS_URL` unset everything degrades gracefully to single-instance) — completing full horizontal scaling
- [ ] Usage & cost governance: cost reports, quotas, and overage alerts on top of the existing `usage_logs` (per user / model / agent / tokens / latency)

**Trustworthy document assets**

- [ ] Document version chain & rollback: automatic snapshots before AI / OfficeCLI writes plus OnlyOffice forcesave versions, every change attributed (human vs. AI), with diffing and one-click rollback

**Collaboration & enterprise integration**

- [ ] Chat-ops notification channels: Slack / DingTalk / WeCom / Feishu webhooks (in-app inbox and email already ship; the dispatcher's pluggable channel architecture means new channels need zero schema changes)
- [ ] SSO / directory integration: OIDC / OAuth2 / LDAP against your corporate identity provider

**Ecosystem**

- [ ] Industry skill packs and MCP integration examples (ERP / CRM / knowledge bases) for the skill marketplace

Issues and PRs welcome.

## 📄 License

Released under the [GNU General Public License v3.0 or later](LICENSE) (GPL-3.0-or-later). Bundled third-party components (npm packages, vendored assets such as KaTeX/MathLive, etc.) remain under their respective licenses.

> ⚠️ Third-party licensing: OnlyOffice Document Server **Developer Edition** (Automation API) requires a valid `license.lic` from OnlyOffice; bundled skills such as OfficeCLI follow their own licenses (Apache-2.0, etc.). Review the relevant terms before commercial integration.

---

<div align="center">

**SALLY — every company deserves its own AI Office agent.**

Hosted apps: **[🌐 Global · www.sally.bot](https://www.sally.bot)** ｜ **[🌏 China · sallybot.cn](https://sallybot.cn)**

Self-hosting help · industry-specific agents · MCP integrations — reach us through the website or open an issue.

</div>
