# Fix Pack analysis (`sally.bot-fix-pack-2026-10-29.xlsx`)

Vendor **Developer Fix Pack** (Think Biz), generated **2026-10-29** from crawl **2026-10-28** (146 pages checked).

This file is the **engineering backlog**, not the same shape as the client-facing [All On Page Changes for Approval.md](./All%20On%20Page%20Changes%20for%20Approval.md):

| Document | Audience | Focus |
| --- | --- | --- |
| Approval md | Sign-off | 25 URLs + interlinking + sample schema / llms |
| **Fix Pack xlsx** | Developers | 610 issues, redirects, broken links, 42 SEO copy rows, 1 FAQ schema |

---

## Sheet overview

| Sheet | Rows | What it is |
| --- | ---: | --- |
| **Summary** | — | 13 CRITICAL, 170 WARNING, 427 NOTICE |
| **1 Template fixes** | 4 | Site-wide: schema in HTML, LCP, www redirect, llms.txt |
| **2 Page fixes** | 606 | Per-page issues (Technical / Keyword / On-page / AEO) |
| **3 Redirects** | 35 | Suggested **301** (mostly `/pages/*.md` → clean URLs) |
| **4 Schema** | **1** | **FAQPage JSON-LD on `/en` only** (not the Service blocks from approval §5) |
| **5 New titles & descriptions** | **42** | Exact title, meta, H1 — superset of approval §3 |
| **6 Broken links** | 236 | Where to edit links (34 broken internal, 201 “redirected internal”) |
| **7 Images ALT** | 0 | — |
| **8 Indexing** | 0 | (needs GSC connected in their tool) |

---

## Sheet 5 — 42 pages (SEO copy)

Paths (path only):

`/en`, `/en/download`, `/en/enterprise`, `/en/excel`, `/en/outlook`, `/en/powerpoint`, `/en/pricing`, `/en/sally`, `/en/word`, `/auth/signin`, `/introduction`, `/install/*`, `/office/*`, `/google-workspace/*`, `/guide/*`, `/offline-deployment/*`, `/model-configuration`, `/earn-free-trial`, `/academic/{analyze-data,equation-numbering,formula,latex-to-word,references}`, `/legal/*`, `/wps-doc/entry/publish.html`

**Not in Fix Pack sheet 5:** `/academic/markdown-to-word`, `/academic/three-line-table` (still only our own frontmatter).

### vs what we already shipped (web-chat `057e06d21`)

| Status | Pages |
| --- | --- |
| **Done (approval §3 + locales)** | Most of the 25 approval URLs and matching Nextra docs |
| **Partial / mismatch** | Several **academic** pages (vendor H1/title differ, e.g. `latex-to-word`), **legal** (we added meta; vendor wants specific H1 text in body), **`/en/pricing`** (Fix Pack adds SEO **title**: “Sally Suite pricing for Geek, Personal and Enterprise”), **`/wps-doc/entry/publish.html`** (still Chinese `<title>`, no EN SEO) |
| **Extra in Fix Pack only** | Same URLs as above plus full **legal** copy block |

Use sheet **5** column “New value (exact)” as source when closing gaps.

---

## Sheet 4 — Schema (important clarification)

Fix Pack lists **one** block: **FAQPage** on `https://www.sally.bot/en`.

The **Service** JSON-LD blocks in the approval PDF (pricing, `/office/excel`, locale enterprise, etc.) are **not** duplicated in Fix Pack sheet 4. We already implemented Service + Organization from the approval doc; Fix Pack adds **FAQPage** as additional work.

FAQ draft includes `[confirm: Excel capabilities to list]` — edit before publish.

---

## Sheet 3 — Redirects (35)

Pattern: legacy or wrong paths → canonical Nextra/marketing URLs.

Examples:

- `/pages/install/office.md` → `/install/office`
- `/en/docs/terms-of-service` → `/legal/terms-of-service`
- `/docs/terms-of-service` → `/legal/terms-of-service`

**Review before import:**  
`/pages/legal/privacy.md` → `/legal/cookie-privacy` looks **wrong** (should be `/legal/privacy`). Confirm with vendor.

Implement in `web-chat/next.config.js` (or middleware) as 301s.

---

## Sheet 6 — Broken links (high-impact patterns)

Many issues are **locale-less marketing links** that 404 or redirect:

| Broken target | Occurrences | Fix |
| --- | ---: | --- |
| `/pricing` | 20 | Use `/{locale}/pricing` or locale-aware helper |
| `/sally` | 20 | `/{locale}/sally` |
| `/download` | 11 | `/{locale}/download` |
| `/chat` | 11 | Confirm real URL or remove |
| `/legal/cookie-privacy/` | 20 | Trailing slash — normalize in links or redirect |
| `/{locale}/` (trailing slash) | 9×11 locales | Middleware canonicalization |
| `/pages/*.md` | ~34 | Fix Nextra internal links **or** sheet 3 redirects |

Code hotspots (non-exhaustive): `components/PageHeader.tsx`, `DropMenu.tsx`, `UserPoint.tsx`, `Support.tsx`, footer/nav JSON.

---

## Sheet 1 — Template fixes

| ID | Issue | Our status |
| --- | --- | --- |
| T1 | No structured data in server HTML | **Partially done** — JSON-LD in layout; vendor crawl may pre-date deploy |
| T2 | LCP 4.5s on `/en` | **Open** — performance, not copy |
| T3 | www vs non-www | **Open** — Vercel/host config |
| T4 | No llms.txt | **Done** — `public/llms.txt` |

---

## Recommended next batch (priority)

1. **FAQPage** on `/en` home (sheet 4).
2. **301 redirects** (sheet 3) after fixing privacy target.
3. **Locale-prefixed nav links** (`/pricing`, `/sally`, `/download`) — clears most of sheet 6.
4. **Sheet 5 gaps**: academic + legal H1/title + `/en/pricing` title + WPS publish.html.
5. Re-crawl with vendor tool; ignore keyword/AEO rows until copy redirects are green.

---

## File location

- Spreadsheet: `docs/seo/sally.bot-fix-pack-2026-10-29.xlsx`
- Implementation tracker: [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md)
