# SEO implementation status (www.sally.bot)

Source of truth for requirements:

- Client sign-off: [All On Page Changes for Approval.md](./All%20On%20Page%20Changes%20for%20Approval.md)
- **Developer backlog:** [FIX_PACK_ANALYSIS.md](./FIX_PACK_ANALYSIS.md) (2026-10-29) · [FIX_PACK_2026-10-30.md](./FIX_PACK_2026-10-30.md) · xlsx files in `docs/`
Codebase: `web-chat/` (deploy via Vercel submodule).

Legend: **Done** = implemented in repo · **Partial** = close but not byte-identical to doc · **N/A** = doc says no change · **Open** = not done

Last updated: 2026-11-06 (Fix Pack 2026-10-30: apex→www 301, remove fake ratings, intro GitHub link)

---

## Verification & analytics (separate txt files in `docs/seo/`)

| Item | Status | Location |
| --- | --- | --- |
| GA4 `G-QZT7XLZ61C` | Done | `app/(main)/[locale]/layout.tsx`, `public/script/google-track.js` |
| Google Search Console meta | Done | `metadata.verification` on main + user layouts |
| Bing `msvalidate.01` | Done | same |
| Legacy GSC file `google700d5cdd6df4577d.html` | Unchanged | still in `public/` (can coexist) |

---

## §3 Proposed changes by page (25 URLs)

| URL | web-chat location | Title / Meta / H1 | Status |
| --- | --- | --- | --- |
| `/auth/signin` | `app/(user)/layout.tsx`, `auth/signin/page.tsx` | all three | Done |
| `/install/office` | `pages/install/office.md` | all three | Done |
| `/academic/references` | `pages/academic/references.md` | all three | Done |
| `/google-workspace/chrome-extension` | `pages/google-workspace/chrome-extension.md` | all three | Done |
| `/guide/custom-functions-google` | `pages/guide/custom-functions-google.md` | all three | Done |
| `/guide/tools` | `pages/guide/tools.md` | all three | Done |
| `/install/onlyoffice` | `pages/install/onlyoffice.md` | all three | Done |
| `/introduction` | `pages/introduction.md` | all three | Done |
| `/office/outlook` | `pages/office/outlook.md` | all three | Done |
| `/offline-deployment/deploy-on-windows` | `pages/offline-deployment/deploy-on-windows.md` | all three | Done |
| `/earn-free-trial` | `pages/earn-free-trial.md` | all three | Done |
| `/google-workspace/google-docs` | `pages/google-workspace/google-docs.md` | all three | Done |
| `/google-workspace/google-sheets` | `pages/google-workspace/google-sheets.md` | all three | Done |
| `/google-workspace/google-slides` | `pages/google-workspace/google-slides.md` | all three | Done |
| `/guide/agents` | `pages/guide/agents.md` | all three | Done |
| `/install/wps` | `pages/install/wps.md` | all three | Done |
| `/office/excel` | `pages/office/excel.md` | all three | Done |
| `/office/powerpoint` | `pages/office/powerpoint.md` | all three | Done |
| `/en/download` | `download/layout.tsx`, `messages/*/download.json` | all three | Done (+ all locales) |
| `/model-configuration` | `pages/model-configuration.md` | all three | Done |
| `/office/copilot-vs-sally` | `pages/office/copilot-vs-sally.md` | all three | Done |
| `/en` | `messages/*/home.json`, `home-client.tsx` | all three | Done (+ 11 locales) |
| `/en/enterprise` | `messages/*/enterprise.json`, `enterprise/page.tsx` | meta + H1 | Done (+ locales) |
| `/en/pricing` | `pricing/layout.tsx`, `pricing/page.tsx`, `messages/*/price.json` | meta + H1 (no SEO title in doc) | Done |
| `/en/sally` | `messages/*/sally.json`, `sally/page.tsx` | meta + H1 | Done (+ locales) |

**Also implemented (not in §3 table):** `/office/word`, `/en/word|excel|powerpoint|outlook` marketing pages, deploy Mac/Linux docs, Nextra `titleSuffix`, 11-locale product metadata.

**Not in §3:** other `pages/academic/*` — already have title/description frontmatter (no vendor copy). `pages/legal/*` — **Done** (title + meta frontmatter only). `pages/guide/custom-functions.md` — **Done** (basic frontmatter + H1).

---

## §4 Interlinking

| Requirement | Status | Notes |
| --- | --- | --- |
| Link to `/auth/signin` from `/en`, `/en/excel`, `/en/outlook` | Done | Footer + hero/body links (all locales on product pages) |

---

## §5 Structured data, robots, llms.txt

| Item | Status | Notes |
| --- | --- | --- |
| Organization (site-wide) | Done | Richer JSON-LD in `app/(main)/[locale]/layout.tsx` (superset of doc proposed) |
| Service on **pricing** (all locales, incl. `/ru`, `/ko`) | Done | `pricing/layout.tsx` |
| Service on **download** (all locales) | Done | `download/layout.tsx` |
| Service on **enterprise / excel / outlook / word / powerpoint / sally** (marketing) | Done | respective `page.tsx` |
| Service on **Nextra** `/office/excel`, `/word`, `/powerpoint`, `/outlook` | Done | JSON-LD in each `.md` |
| Doc-listed locale-specific blocks (14 URLs in §5) | Done | Covered by dynamic metadata or Nextra scripts above |
| FAQPage on `/en` (Fix Pack sheet 4) | **Open** | Ready JSON in xlsx; fix `[confirm: Excel…]` before paste |
| `robots.txt` | Done | Matches doc intent (*no change needed*); reverted extra `/profile/` + `host` |
| `llms.txt` | Done | `public/llms.txt`; xlsx template fix T4 satisfied |

Shared helpers: `lib/seo-service-schema.ts`, `components/JsonLdScript.tsx`.

---

## §2 Summary vs reality

| Doc claim | Notes |
| --- | --- |
| 41 pages / 97 changes | §3 lists **25 pages**; rest + extra schema in Fix Pack |
| 29 SEO titles / 41 metas / 27 H1s | **25-page block** covered; extra locales are implementation choice, not in vendor table |

---

## Suggested reply to SEO vendor

See **Reply email (2026-10-29)** below — copy from there when sending to Sarvesh / Think Biz.

### Reply email (2026-10-29)

**To:** (your SEO contact — e.g. Sarvesh / ankit@thinkbizsolutions.com)  
**Subject:** www.sally.bot — on-page SEO changes deployed

Hi Sarvesh / team,

Thank you for the on-page audit and the “All On Page Changes for Approval” document.

We have implemented the recommended changes in our own Next.js codebase (we did not grant CMS or hosting access). The updates are deployed to production on www.sally.bot via our usual release process (commit `057e06d21` on the web-chat repository).

**Completed as per your document:**
- **§3 — All 25 listed URLs:** SEO titles, meta descriptions, and H1 updates (plus aligned copy on our locale marketing pages where applicable).
- **§4 — Internal linking:** Links to `/auth/signin` from `/en`, `/en/excel`, and `/en/outlook` (and footer), using the suggested anchor text on English pages.
- **§5 — Structured data:** Organization / WebSite / SoftwareApplication site-wide; **Service** schema on pricing, download, enterprise, product landing pages (Word, Excel, PowerPoint, Outlook, Sally Desktop), and Nextra `/office/*` guides.
- **Analytics & verification:** GA4 (`G-QZT7XLZ61C`), Google Search Console, and Bing Webmaster verification tags.
- **llms.txt:** Published at https://www.sally.bot/llms.txt (merged with the Fix Pack excerpt in your doc; the tail was truncated in the PDF/markdown you sent).
- **robots.txt:** Left unchanged, per your “no change needed” note.

**Fix Pack received (`sally.bot-fix-pack-2026-10-29.xlsx`):** We are working through sheet **3 Redirects**, sheet **6 Broken links**, sheet **5** copy gaps, and **FAQPage** on `/en`. See [FIX_PACK_ANALYSIS.md](./FIX_PACK_ANALYSIS.md).

**Please confirm:**
1. Redirect target for `/pages/legal/privacy.md` — your sheet points to `/legal/cookie-privacy`; we believe it should be `/legal/privacy`.
2. Re-crawl after our next deploy and share anything still failing validation.

We consider the items in §3–§5 of your approval doc **approved as proposed**. If you need a signed §6 approval form, let us know.

Best regards,  
[Your name]  
[Company / Sally Suite]

---

## Overall

| Area | Status |
| --- | --- |
| §3 (25 URLs) | **Done** |
| §4 interlinking | **Done** |
| §5 schema (approval doc Service + Organization) | **Done** |
| Fix Pack: 35 redirects + nav broken links | **Done** (deploy `40461ec9a`; privacy → `/legal/privacy`) |
| Fix Pack: FAQPage `/en` | **Done** (same deploy) |
| Fix Pack: sheet 5 copy (42 pages) | **Mostly done** — EN marketing metadata/H1 aligned; Nextra H1 touch-ups ongoing |
| Fix Pack: error messages / downloadUrl links | **Done** (batch 7) |
| Fix Pack: 606 keyword/AEO rows | **Backlog** (after technical fixes) |

## Local checklist for approval md

When you tick **Approve** in `All On Page Changes for Approval.md`, mirror any **Change** notes here and update the corresponding `web-chat` files above.
