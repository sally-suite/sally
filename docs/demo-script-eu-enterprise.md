# Sally Enterprise — Live Demo Script (European Enterprise Customer)

> Demo focus: **Admin & governance console** + **Office / OnlyOffice add-ins**, with an emphasis on what European enterprises care about most: **data sovereignty, auditability, compliance and private deployment**.
>
> All UI references below are verified against the live admin console. Suggested duration: **40 minutes** (25 min demo + 15 min Q&A).

---

## 1. Demo Objectives

By the end of the session, the customer should understand:

1. **What Sally is** — an AI assistant embedded directly inside Word, Excel, PowerPoint, Outlook, WPS and OnlyOffice, driven by natural language.
2. **How IT stays in control** — a full admin console for users, models, agents, usage and logs.
3. **How compliance works** — private deployment, data never leaves the company, append-only audit trails, per-user/per-document traceability.
4. **Why it fits European requirements** — GDPR-friendly private deployment, integration with OnlyOffice (itself a European product), optional on-prem / EU-hosted LLMs.

---

## 2. Suggested Agenda

| # | Section | Duration | What it proves |
|---|---------|----------|----------------|
| 0 | Opening & agenda | 2 min | Professional, prepared |
| 1 | Product overview (architecture, 1 slide/diagram) | 3 min | AI where people already work |
| 2 | End-user experience: OnlyOffice AI panel + collaboration | 8 min | Immediate productivity value |
| 3 | Admin console walkthrough (main course) | 15 min | Enterprise control & governance |
| 4 | Security & compliance summary | 5 min | GDPR / data sovereignty answers |
| 5 | Q&A + next steps | 12 min | Commercial alignment |

---

## 3. Pre-Demo Checklist (do 30 min before the call)

- [ ] Stack is healthy: `docker ps` shows `enterprise-chat-nginx-1` (port 3000) and `onlyoffice-documentserver` (port 8000) Up & healthy.
- [ ] Open **http://localhost:3000** → admin console. Log in as the admin account (credentials in `enterprise-chat/.env`: `ADMIN_EMAILS` / `ADMIN_PASSWORD`).
- [ ] **Switch the admin UI to English** — use the language selector in the top-right header of the console (en-US locale is built in). Do this *before* sharing your screen.
- [ ] Dashboard has presentable demo data (currently: 13 users, ~530 LLM calls, ~7.1M tokens over 30 days — fine to show as "pilot usage").
- [ ] Prepare 2–3 sample documents to show in OnlyOffice (e.g., a report .docx, a budget .xlsx) with existing chat history so the session log looks real.
- [ ] OnlyOffice editor loads at port 8000 without errors; open one document once before the call to warm it up.
- [ ] Close tabs you don't need; hide the `.env` file and any real API keys on screen.
- [ ] Have the architecture diagram ready (see `backups/docs/architecture-customer.md`).

---

## 4. Opening Pitch (say this, ~30 seconds)

> "Thank you for your time. Today I'll show you **Sally Enterprise** — an AI assistant that works inside the office tools your teams already use: Microsoft Office, WPS and OnlyOffice. Everything is deployed **on your own infrastructure**, so documents and conversations **never leave your company**. I'll spend most of the time on the part your IT and compliance teams care about: the **management console** — user control, model control, usage analytics and full audit trails. Then we'll look at the user experience inside OnlyOffice, including AI-assisted editing and real-time collaboration."

**Then share the architecture diagram (4 layers, bottom-up):**

1. **Model layer** — any LLM: OpenAI-compatible cloud APIs, or **on-prem models (e.g., Ollama)** — your choice.
2. **Enterprise service layer** *(private deployment — data stays inside the company)* — account & permissions, agent management, model gateway, **audit & logs**.
3. **Assistant layer** — Sally sidebar: agents (writer / data analyst / slide designer / email secretary) + tools.
4. **Business layer** — Word / Excel / PowerPoint / Outlook / WPS / OnlyOffice.

> Key sentence: **"The AI capabilities are centralized; the data and control are decentralized — inside your enterprise."**

---

## 5. Part 1 — End-User Experience in OnlyOffice (8 min)

*Goal: show value in the tool the customer already uses. OnlyOffice is popular with European companies — emphasize that Sally plugs into **their existing** OnlyOffice Document Server (Enterprise/PE edition supported).*

### 5.1 AI Sidebar inside a document (4 min)

1. Open a sample .docx in the OnlyOffice editor → the **Sally panel** opens alongside the document (AI mode).
2. Demonstrate 2–3 quick actions, e.g.:
   - Select a paragraph → "Rewrite this more formally and keep it under 80 words." → AI returns a **replace card**; apply it.
   - "Summarize this document in 5 bullet points."
   - Ask a question about the document content ("What deadlines does this contract mention?").
3. Mention the same experience exists in **Word, Excel, PowerPoint, Outlook and WPS** — one agent core, many hosts:
   - Word: writing, rewriting, formatting, tracked-changes replacement
   - Excel: analysis, formulas, charts, reports
   - PowerPoint: outline → full slide generation, beautification
   - Outlook: drafting, summaries, reply suggestions, tasks & calendar

### 5.2 Multi-user collaboration mode (4 min)

1. Open the same document in a **second browser window** (incognito, another test user).
2. From the OnlyOffice **Plugins menu**, launch Sally's **Collaboration mode** — the panel becomes a shared AI chat attached to the document.
3. Show both users seeing the same conversation; AI can act on the document (via the plugin bridge) while both users watch.
4. Talking point: *"AI becomes a participant of the collaboration — drafting while humans review, with every action recorded on the server."*

> Note: OnlyOffice **Enterprise/PE** edition works through the plugin bridge; **Developer edition** additionally supports the Automation API. The admin console has a dedicated page to configure and test this (Section 6.7).

---

## 6. Part 2 — Admin Console Walkthrough (15 min, the main course)

*Goal: convince IT/compliance that they are in control. Follow the left menu top-to-bottom. Everything below is verified in the live console.*

### 6.1 Dashboard — Operations Overview (2 min)

- Stat cards for a chosen period (7/30/90 days): **total users, LLM calls, token consumption (input/output split), average response latency, total sessions**.
- Talking point: *"One screen tells IT whether adoption is healthy and what AI is costing — before the invoice surprises anyone."*

### 6.2 User Management (3 min)

- Table: **email, name, enabled toggle, registration date**, actions Edit / Delete; search by email/name; separate **Admin / User tabs**.
- Admins can create accounts directly and **disable an account instantly** (e.g., an employee leaving).
- Talking point: *"Accounts are provisioned and revoked by your own administrators. Registration can be switched off entirely, so only invited users get in."*
- Compliance angle: instant de-provisioning = leaver management, a standard GDPR/ISO 27001 control.

### 6.3 Model Management — the strategic page (3 min)

- **Providers** cards: OpenAI, OpenRouter, DeepSeek, Aliyun, SiliconFlow, Mistral, Zhipu — plus any **OpenAI-compatible endpoint**, which covers **on-prem deployments via Ollama** or a private vLLM/Azure OpenAI endpoint.
- Configured models list (e.g., `deepseek-flash`, `qwen3.6-27b`) — admin decides **which models users can see**, per deployment.
- Talking points (very important for European customers):
  - *"You choose where inference happens. For sensitive workflows, point Sally at a model running **inside your own network** — then no content ever reaches a third party."*
  - *"Different departments can be given different model allowances."*

### 6.4 Session Logs — AI activity traceability (3 min)

- Filters: **user email, model, source** (chat / office add-in), period 7/30/90 days; chart of daily session distribution; totals for sessions & messages.
- Table columns: **Session ID, Document ID, User, Source, Model, Input summary, Message count, LLM call count, created/updated time** — click a row to inspect the full conversation detail.
- Talking point: *"Every AI interaction is recorded: who asked, from which document, through which model. If an auditor or DPO asks 'what did the AI do with our data?', you can answer precisely."*

### 6.5 Audit Logs — append-only operation trail (2 min)

- Columns: **time, operator, module, action, request path, result (success/failure), duration, IP**; expandable request parameters.
- Filters: **operator email, module, keyword, date range, failure-only toggle**.
- What gets recorded automatically: all admin API operations, **failed login attempts**, and even **guest collaborator document saves** through OnlyOffice callbacks. Sensitive fields in request bodies are sanitized before storage. The table is **append-only** (no updates/deletes).
- Talking point: *"This is the trail your security team needs for ISO 27001 / GDPR accountability — immutable, searchable, exportable."*

### 6.6 Usage Statistics (1 min)

- Token totals (input/output), call counts, **active users**, average latency; per-user filtering; daily token chart.
- Talking point: *"Chargeback and budgeting per team becomes possible."*

### 6.7 OnlyOffice Integration Config (1.5 min)

- Form: **edition** (Enterprise / Developer), external DS URL, internal URLs (DS→app and app→DS), **JWT toggle + secret**.
- **Test Connection** button — server-side healthcheck of the Document Server.
- Talking point: *"We connect to your existing OnlyOffice server — no re-platforming. Changes apply immediately, no container restart."*

### 6.8 Agent, Skills & Content Governance (1.5 min, quick pass)

- **Agents** (custom + built-in): prompt & permission configuration centrally managed — *"IT controls what the AI is allowed to do."*
- **Skills / Tools / MCP management**: extend the assistant with internal capabilities, centrally curated.
- **Format presets & user prompt library**: standardize company writing styles and approved prompt templates.

### 6.9 Site Configuration & Plugin Distribution (1 min)

- **Site config**: site name, logo, theme color, contact email, **registration on/off**, language & dark mode defaults → *"fully white-labeled to your brand."*
- **Email config**: SMTP for system notifications.
- **Plugins menu**: ready-made installation packages for **Office add-in (macOS .sh / Windows .ps1), Outlook add-in, WPS add-in, OnlyOffice plugin (.zip/.plugin)** — *"IT can roll out the plugins to hundreds of desktops with existing software distribution tools."*

---

## 7. Security & Compliance Summary (5 min — the slide you can leave behind)

| Requirement | How Sally Enterprise answers |
|---|---|
| **Data residency / GDPR** | Fully private deployment (Docker Compose: app + nginx + PostgreSQL + Redis) on customer infrastructure. Documents, projects, chat history and audit logs stay in your database and file storage. |
| **No third-party data flow** | LLM gateway is provider-agnostic — choose on-prem models (Ollama / OpenAI-compatible) so **no content leaves the network**. Cloud providers optional and selectable per deployment. |
| **Access control** | JWT-based auth (30-day sessions), bcrypt-hashed passwords, admin/user role separation, instant account disable, registration toggle for invite-only operation. |
| **Auditability** | Append-only audit log (operator, module, action, path, result, IP, user-agent, duration, sanitized request body), incl. failed logins and guest document saves; searchable and filterable in the console. |
| **AI usage traceability** | Full session logs per user/document/model with conversation details, retention under your control (your own database). |
| **Cost & capacity control** | Usage analytics per user and model; admin-controlled model catalog. |
| **Deployment control** | Standard Docker stack behind your nginx/reverse proxy; TLS terminated at your existing infrastructure; horizontal scaling via replicated app containers behind the load balancer. |

> Honest-language tips (avoid overclaiming):
> - SSO/LDAP/SCIM: say *"on our roadmap; today accounts are managed in the admin console."*
> - Rate limiting: *"currently enforced at your reverse-proxy / gateway layer."*
> - Encryption at rest: *"PostgreSQL and disk-level encryption follow your company standard — we deploy inside your environment, so your policies apply."*

---

## 8. Anticipated Questions & Suggested Answers

**Q: "Where does our data go when an employee uses the AI?"**
A: "Document content goes from the plugin to your own Sally server over HTTPS. The server talks to the LLM you selected — if that's an on-prem model, the data never leaves your network. Chat history and files are stored in your PostgreSQL and your file system, not ours."

**Q: "Can we use our existing OnlyOffice server?"**
A: "Yes — that's a core design. The admin console has an OnlyOffice integration page where you point Sally at your Document Server (Enterprise or Developer edition), configure JWT, and test the connection. We auto-detect the edition and adapt."

**Q: "Which LLMs are supported? We need EU-hosted ones."**
A: "Any OpenAI-compatible endpoint works: OpenAI, Azure OpenAI, Mistral (European), or fully on-prem via Ollama/vLLM. The model catalog is admin-controlled."

**Q: "How do we deploy and update?"**
A: "Docker Compose: app containers behind nginx, PostgreSQL, Redis, optional OnlyOffice Document Server. Updates are new images + data volume migration. Typical pilot setup is under a day."

**Q: "How is it licensed / priced?"** *(fill in your commercial terms — e.g., per-seat annual license, pilot package)*

**Q: "What about user adoption?"**
A: "No new tool to learn — the AI lives inside Word/Excel/PowerPoint/OnlyOffice. Admins can roll out plugins via the ready-made installer packages, and usage analytics show adoption in week one."

**Q: "Can we restrict what the AI is allowed to do?"**
A: "Yes — agents, tools, skills and MCP integrations are centrally configured by admins; users only see approved capabilities."

---

## 9. Closing & Next Steps

> "To summarize: Sally Enterprise brings AI **into** the documents your teams already work in, while your IT keeps full control over users, models and data — with complete audit trails for your compliance team. Our suggestion: a **2–4 week pilot** with one department, deployed on your infrastructure or ours for the pilot, with a fixed success criterion such as 'drafting time reduced by X%'. Would next week work for a technical deep-dive with your IT team?"

Leave-behinds to offer:
- This demo document & architecture diagram (EN)
- Trial environment access for their IT team
- Deployment guide (Docker Compose) and security questionnaire responses on request

---

## 10. Key Phrase Cheat Sheet (EN → 中文，供你提前练习)

| English phrase | 中文意思 |
|---|---|
| "Everything is deployed on your own infrastructure." | 一切都部署在你们自己的基础设施上 |
| "Data never leaves your company." | 数据不会离开贵公司 |
| "This is an append-only audit trail." | 这是只增不改的审计日志 |
| "You decide which models users can access." | 由你们决定用户可以使用哪些模型 |
| "Point Sally at an on-prem model — no content reaches a third party." | 把 Sally 指向本地部署模型，内容不会传给第三方 |
| "Every AI interaction is recorded: who, which document, which model." | 每次 AI 交互都有记录：谁、哪个文档、哪个模型 |
| "We integrate with your existing OnlyOffice server." | 我们对接你们现有的 OnlyOffice 服务器 |
| "Accounts can be disabled instantly when employees leave." | 员工离职时可以立即停用账号 |
| "Let me show you the admin console." | 我来演示一下管理后台 |
| "That's a great question — let me come back to it at the end." | 这个问题很好，我在最后统一回答 |
| "Would a two-week pilot work for your team?" | 两周的试点对你们团队可行吗？ |

---

*Prepared 2026-11-26. Environment references: admin console at http://localhost:3000 (nginx → app), OnlyOffice DS at port 8000; admin credentials in `enterprise-chat/.env`. Verified pages: Dashboard, Users, Sessions, Audit Logs, Usage, Models, Config, OnlyOffice Config, Plugins (Office/Outlook/WPS/OnlyOffice).*
