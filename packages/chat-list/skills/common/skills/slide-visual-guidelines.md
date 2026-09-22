---
name: slide-visual-guidelines
description: "Professional design guidelines for PowerPoint slides, including color palettes, layout systems, typography, visual elements, and spacing. Use this as a reference whenever designing or styling slide content to ensure a premium, modern aesthetic."
---

# Slide Visual Guidelines

These guidelines ensure all slides maintain a professional, premium, and consistent visual style.

## Visual Representation Hierarchy

For every visual element, choose the most appropriate representation, in this priority order:

```text
1. Native PowerPoint object   → 2. SVG   → 3. PNG/JPEG (raster)
```

- **Native PowerPoint objects** (preferred): titles, body text, labels, tables, charts, simple rectangles/ovals/lines, background blocks, simple diagrams. These keep the deck fully editable.
- **SVG** (second choice, great for vectors): icons beyond Lucide, architecture diagrams, process diagrams, custom arrows/connectors, timelines, infographics, decorative vector graphics. SVG stays sharp at any size. Use the built-in `svgToDataUri` helper (available in the code runtime) to insert SVG strings.
- **PNG/JPEG** (last resort): photographs, screenshots, AI-generated raster imagery, textures — things that cannot reasonably be represented as vectors.

Additional SVG rules:
- SVG must be self-contained: no external fonts, CSS, scripts, animations, or URLs. Prefer simple elements (`path`, `rect`, `circle`, `line`, `polyline`, `polygon`).
- Do NOT put important business text inside SVG `<text>` — keep labels editable via `slide.addText()` and use SVG only for boxes, arrows, connectors, and icons.
- PptxGenJS colors use hex WITHOUT `#` (e.g., `"2563EB"`); SVG attributes use `#` (e.g., `stroke="#2563EB"`). Do not confuse the two.

## Design Philosophy

1. **Pick a bold, content-informed color palette**
   The palette should feel designed for the specific topic.
2. **Dominance over equality**
   One color should dominate (60-70% visual weight), with 1-2 supporting tones and one sharp accent.
3. **Dark/light contrast strategy**
   Use dark backgrounds for title and conclusion slides, and light backgrounds for content slides.
4. **Commit to a visual motif**
   Pick one distinctive element (e.g., rounded image frames, accent bars) and repeat it across the deck.
5. **Plan the slide flow**
   Ensure a logical progression from Title to Overview to Content to Conclusion.

## Color Palettes

| Theme | Primary | Secondary | Accent | Best For |
|-------|---------|-----------|--------|----------|
| **Midnight Executive** | `1E2761` | `CADCFC` | `FFFFFF` | Corporate, finance, consulting |
| **Forest & Moss** | `2C5F2D` | `97BC62` | `F5F5F5` | Sustainability, nature, wellness |
| **Coral Energy** | `F96167` | `F9E795` | `2F3C7E` | Startups, creative, youth brands |
| **Warm Terracotta** | `B85042` | `E7E8D1` | `A7BEAE` | Lifestyle, food, artisan |
| **Ocean Gradient** | `065A82` | `1C7293` | `21295C` | Tech, SaaS, data |
| **Charcoal Minimal** | `36454F` | `F2F2F2` | `212121` | Architecture, premium brands |
| **Teal Trust** | `028090` | `00A896` | `02C39A` | Healthcare, education, fintech |
| **Berry & Cream** | `6D2E46` | `A26769` | `ECE2D0` | Beauty, fashion, lifestyle |
| **Sage Calm** | `84B59F` | `69A297` | `50808E` | Wellness, mindfulness, B2B |
| **Cherry Bold** | `990011` | `FCF6F5` | `2F3C7E` | Food, entertainment, events |

**Application Rules:**
- **60-70%** Primary (backgrounds, major shapes)
- **20-30%** Secondary (cards, supporting blocks)
- **5-10%** Accent (CTAs, highlights, key numbers)
- **NEVER** use "#" with hex colors (causes corruption). Use `"FF0000"` instead.

## Layout System

All coordinates assume `LAYOUT_WIDE` (13.3" × 7.5"). Match the layout to the information, not the other way around:

| Slide Purpose | Recommended Layout |
|---------------|-------------------|
| **Title / Cover** | Full-bleed dark background, centered or left-aligned. Large title (40-54pt). |
| **Section Divider** | Dark background, section number + one bold statement centered. Keep it minimal. |
| **Executive Insight** | Title → large key metric/conclusion → supporting explanation → small evidence annotation. |
| **Content Overview** | Left title + right 2x2 grid or icon list. |
| **Two-Column Compare** | 50/50 split with clear separators; left concept/explanation, right evidence/visual. |
| **Comparison Table** | Rows = dimensions, columns = options; highlight the differentiating cells. |
| **Matrix** | 2-axis grid (e.g., Low/High × Category A/B/C) when information has two natural dimensions. |
| **Data / Stats** | Big numbers (60-100pt) with labels, delta, and context — not every number huge. |
| **KPI Dashboard** | Large KPI + delta + small supporting chart + context annotation per metric. |
| **Process / Timeline** | Horizontal or vertical flow with numbered steps: number, short title, one-line explanation. |
| **Architecture Diagram** | Layered flow (Users → App → Platform → Services → Data) with grouped containers; SVG for complex connectors, native text for labels. |
| **Funnel / Pyramid** | Staged narrowing (funnel) or layered hierarchy (pyramid) shapes. |
| **Before / After** | Side-by-side "BEFORE / AFTER" panels with a connecting arrow; same deck palette, contrasting emphasis. |
| **Image-Heavy** | Half-bleed image panel (left or right 40-50%). |
| **Quote** | Centered large text with subtle background accent. |

**Standard Dimensions (LAYOUT_WIDE 13.3" × 7.5"):**
- **Margins**: 0.5" minimum from all edges.
- **Gutter**: 0.3-0.5" between blocks.
- **Content safe zone**: x: 0.5–12.8, y: 0.4–7.1.
- **Title → content spacing**: 0.3-0.6". Card padding: 0.15-0.3".

## Typography

| Header Font | Body Font | Mood |
|-------------|-----------|------|
| Arial Black | Arial | Bold, modern, tech |
| Georgia | Calibri | Elegant, editorial |
| Calibri | Calibri Light | Clean, corporate |
| Cambria | Calibri | Professional, trustworthy |
| Trebuchet MS | Calibri | Friendly, approachable |

**Type Scale (LAYOUT_WIDE):**
- **Slide title**: 28-34pt (Bold) — cover/section titles may go 40-54pt
- **Section header**: 16-22pt (Bold/Semibold)
- **Body text**: 12-16pt (Regular, Left-aligned)
- **Annotation / caption**: 9-11pt (Muted color)
- **Footnote / source**: 7-9pt (Muted color)
- **Stat callout**: 60-100pt (Bold) — reserve for the single hero metric

Use no more than 3-5 distinct font sizes on a single slide. Create hierarchy with bold weight and color, not extra sizes. Never shrink text below ~9pt just to fit more content — simplify wording or rebalance the layout first.

**Text box rule:** Each line or paragraph of text gets its own `addText()` text box, so style and spacing are controlled per element. Do not put differently-styled text (title + body + caption, or unrelated lines) into one text box — it squeezes lines together and prevents independent layout control.

## Visual Elements

- **RECTANGLE**: Use for cards and background panels.
- **ROUNDED_RECTANGLE**: Use for buttons/badges. **ALWAYS** set `rectRadius: 0.1` or `0.05`.
- **OVAL**: Use for icon containers or accent dots.
- **ICONS**: Use **Lucide icons** for all visual highlights. **STRICTLY FORBIDDEN**: Never use Emojis (e.g., 🚀, ✅).
- **SHADOWS**: Keep subtle (opacity: 0.15, blur: 6). Use `shadow: { type: "outer", color: "000000", blur: 6, offset: 2, angle: 135, opacity: 0.15 }`.

## Table Design

- **Background Matching**: Tables do NOT support transparent backgrounds and default to white. You **must** explicitly set the `background` in `cellStyle` to match the color of the slide or the area where the table is placed.
- **Three-Line Style**: By default, tables use a clean "three-line" professional style. Focus on text alignment and contrast rather than heavy borders.
- **Text Contrast**: Always ensure the font `color` in `cellStyle` or `cells` has high contrast with the chosen `background` color.

## Chart Design

Charts should communicate a point — never add one just to look sophisticated.

- Remove unnecessary legends and grid lines; prefer direct data labels.
- Highlight only the important series; keep secondary data visually quiet.
- Use meaningful axis labels and restrained colors (1 dominant + 1-2 supporting).
- No 3D charts; avoid pie charts with many categories (use DOUGHNUT or a bar chart instead).
- Give every chart a "so what" — a title or annotation stating the takeaway.

## Content Quality

1. **Titles state conclusions, not topics.** Prefer "Enterprise adoption is constrained more by integration than model quality" over "Challenges". Avoid generic titles like "Introduction" / "Overview" / "Conclusion".
2. **Information density with hierarchy.** Avoid large empty areas and "title + 3 generic bullets" slides. Add supporting stats, comparisons, annotations, callouts, sources. But never fill space without meaning.
3. **Specific, concrete language.** "AI reduces repetitive document work by moving execution from manual editing to intent-driven workflows" beats "AI improves efficiency".
4. **Cards must carry distinct roles.** Never create a 3-card layout just because it is easy — each card needs its own purpose, and avoid making every card a different color.
5. **Narrative flow.** A strong deck sequence: Context → Problem → Insight → Evidence → Solution → How it works → Impact → Next step. Vary layouts between slides but keep the visual system consistent.

## Spacing & Alignment

- Maintain a consistent grid across the deck.
- Use **0.5"** minimum margins.
- Leave **20-25% whitespace** for breathing room.
- Align elements to a grid; avoid random positioning.

