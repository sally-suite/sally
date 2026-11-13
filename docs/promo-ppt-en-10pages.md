# SALLY SUITE Marketing Deck Brief | English (10 slides)

> **Use case:** International sales, email PDF, Gamma/Canva/Beautiful.ai input.  
> **Product:** **SALLY SUITE** — Enterprise AI office agent platform (mate-chat monorepo).  
> **Positioning:** WorkBuddy-class **chat-first AI Office**, with deeper **OnlyOffice co-editing**, **human–AI dual-write**, and **self-hosted Docker** delivery.  
> **Format:** **10 slides · 16:9**.

**Visual reference (mandatory):** [`docs/images/sally-suite-promo-visual-reference.png`](images/sally-suite-promo-visual-reference.png) — Sally hero art: **bright** enterprise tech; **no dark full-slide backgrounds**.

---

## Visual system (bright · match reference)

| Dimension | Guideline |
|-----------|-----------|
| **Mood** | Clean, modern B2B; white or off-white canvas (#F8FFFE–#FFFFFF), **not** navy/dark mode decks |
| **Primary** | Mint / emerald green gradient (`#6EE7B7` → `#10B981` → `#059669`), layered-square Sally logo colors |
| **Support** | Soft green glows, sweeping mint/teal curves; headings `#1F2937`, body `#4B5563` |
| **Components** | Glassmorphism cards (frosted white, light blur, thin green border); light 3D / isometric UI mocks; Office icon row |
| **Agent motif** | Optional white robot head, green digital eyes, hub-and-spoke energy lines; pills **Think · Plan · Work · Scale** |
| **Shadows** | Soft drop shadows only |
| **Type** | Sans-serif (Inter); bold titles, regular body |
| **Avoid** | Full-slide black/navy, cyberpunk dark UI, fake logos, misleading Microsoft co-branding |

---

## Master prompt (paste into slide AI)

```
Create a 10-slide, 16:9 landscape B2B pitch deck for "SALLY SUITE — Enterprise AI Office Agents".

Tagline: Chat-first collaboration · Human + AI co-editing · Self-hosted ready.

Visual style MUST match Sally bright marketing reference: white / mint-green enterprise tech aesthetic.
Backgrounds: white and light mint-green gradient curves — NOT dark navy slides.
Primary color emerald/mint (#10B981 family); glassmorphism floating UI cards; light 3D isometric;
green energy connection lines; optional Sally robot mascot + Word/Excel/PPT/Outlook icon tray.
One key message per slide, generous whitespace. Entire deck stays LIGHT — no dark mode backgrounds.
Tone: Credible enterprise SaaS — efficiency, control, auditability, customization — not "replace all workers."
Avoid fake customer logos and misleading Microsoft co-branding.
Final slide: CTA with solid green button (#059669, white text) — private deployment and professional services.
Language: English titles; keep standard terms (Agent, MCP, OnlyOffice, Docker, JWT).
```

---

## Slide 1 | Cover

**Title:** SALLY SUITE  
**Subtitle:** Enterprise AI Office Agents — Browser · Desktop · Office · WPS · Private Cloud  

**One-liner:** Chat-first AI Office like WorkBuddy — with native document co-editing and deploy-on-prem.

**Visual:** White canvas + mint flow lines; left: Sally logo, headline, Office four-icon row; right: robot hub + four glass capability cards (match reference image layout).

---

## Slide 2 | The problem

**Title:** AI stuck in chat — documents live elsewhere  

**Bullets:**

- Generic copilots cannot reliably change **real** Word layouts, Excel formulas, or slide masters  
- Team discussion and file edits happen in **separate tools**  
- Public SaaS raises **data residency** and **model governance** concerns  

**Visual:** Split screen — fragmented apps vs. unified project chat → edit → @AI loop.

---

## Slide 3 | Product thesis

**Title:** Chat is home; documents are the collaboration surface  

**Key ideas (AI-Office PRD):**

- Default home: **project sessions / chat list**, not a file tree  
- Click **Edit** on a file card → dedicated **document session** beside OnlyOffice  
- Review, @AI rewrites, and approvals happen in one **closed loop**

**Visual:** Three-column mock — projects | chat + file cards | co-editing tab.

---

## Slide 4 | Differentiator — dual-write & safety

**Title:** Two AI paths, one mutex — no silent overwrites  

| Online path | Offline path |
|-------------|--------------|
| OnlyOffice live session + plugin JSAPI | DocBuilder batch jobs when **no editors online** |
| AI as virtual collaborator on CRDT stream | Template fill, restructure, new version files |

**Rules:** If `ONLINE_EDITING` → block offline overwrite. Large changes → **preview then apply** in chat.

**Visual:** Simple state machine IDLE ↔ ONLINE_EDITING + task queue icon.

---

## Slide 5 | In-editor experience

**Title:** 70% editor, 30% document chat  

- **Selection AI:** polish, translate, fix (right-click / quick actions)  
- **Sidebar @AI:** multi-user instructions, change lists, approval before apply  
- **Session modes:** document main thread, temporary side thread, return to project chat without closing editor  

**Visual:** Wireframe — OnlyOffice iframe + Sally chat panel.

---

## Slide 6 | One core, many hosts

**Title:** Platform-agnostic agents, host-specific APIs  

**Architecture (3 layers):**

1. **Hosts:** `office-chat`, `wps-*`, `only-chat`, `sally-chat`, `desk-chat`, Google Apps Script variants  
2. **Core `chat-list`:** `IChatPlugin` agents, tool/function calling, streaming LLM, MCP, session tree  
3. **Backend:** Public `web-chat` (Next.js) **or** **Sally Enterprise** (`enterprise-chat`: Fastify + PostgreSQL + JWT)

**Visual:** Hub-and-spoke diagram; webpack `@api` alias per host.

---

## Slide 7 | Sally Enterprise (on-prem)

**Title:** Docker-compose private deployment  

- **Stack:** Fastify 5, PostgreSQL 16, JWT auth, static SPA (`sally-chat`) + **admin** console  
- **Removed vs SaaS:** points, subscriptions, billing — built for intranet  
- **Models:** OpenAI-compatible providers (DeepSeek, Qwen, Ollama, etc.) via admin-configured baseUrl + apiKey  
- **Ops:** volumes for uploads/projects/MCP config; Nginx HTTPS; SSE-friendly reverse proxy  

**Visual:** Docker compose diagram + shield + "data stays in your network."

---

## Slide 8 | Agent platform & extensions

**Title:** More than a sidebar chat — an agent runtime  

- Multiple agents; `@mention` routing; custom agent CRUD  
- **Tools by doc type:** doc / sheet / slide / email function calling  
- **MCP gateway:** connect enterprise systems; paper search, Zotero, custom MCP servers  
- **Wiki knowledge base:** ingest, search, synthesis  
- Skills, prompts, projects, persistent sessions  

**Visual:** Agent cards + MCP plugs + documents flowing into RAG.

---

## Slide 9 | Governance & collaboration

**Title:** Enterprise-ready sharing and permissions  

- Folder ACLs + **external link** flows (view vs request edit)  
- Approved guests join **document session only** — not the full project chat  
- AI changes default to **review mode** in multi-user scenarios  
- Configurable shell/file capabilities and sandbox policies for agent loops  

**Visual:** Shield + approval UI mock (generic, no real PII).

---

## Slide 10 | CTA & services

**Title:** Pilot · Deploy · Customize  

| Try | Deploy | Build with us |
|-----|--------|----------------|
| Browser enterprise POC | Docker + runbook | Industry-specific agents |
| Office / WPS add-in trial | Model + SSO integration | MCP to ERP/CRM/ITSM |
| OnlyOffice co-edit demo | HA / reverse proxy | OEM branding & workflows |

**Contact placeholders:** `[Name]` · `[Email]` · `[Demo URL]`  

**Speaker note (30s):**  
SALLY SUITE matches the WorkBuddy narrative — chat-first AI Office — but adds **real OnlyOffice co-editing**, **mutex dual-write**, and **session isolation**. The same agents run in browser, desktop, Office, and WPS; enterprises deploy with **Docker**, and we offer **custom agents, MCP, and knowledge bases**.

---

## Appendix: Single-image prompt (LinkedIn hero / booth banner)

```
Wide B2B tech hero banner, SALLY SUITE enterprise AI office agents,
bright white and mint-green gradient (NOT dark blue), glassmorphism cards,
friendly white robot mascot green glowing eyes, Sally emerald #10B981 accents,
chat-first OnlyOffice split layout 70/30, dual-path AI writing diagram,
Docker private cloud shield on light background, Office WPS plugin sidebar mock,
clean English typography, no third-party trademarks, 8k professional SaaS marketing
```

---

## Related internal docs

- Product PRD (Chinese): `docs/AI-Office-PRD.md`  
- Enterprise server: `enterprise-chat/README.md`, `enterprise-chat/CLAUDE.md`  
- Monorepo overview: root `README.md`, root `CLAUDE.md`
