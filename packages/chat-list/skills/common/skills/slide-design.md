---
name: slide-design
description: "Use this skill whenever creating, designing, or generating PowerPoint slide decks using the create_slide tool (pptxgenjs). This covers layout design, visual styling, typography, color palettes, slide composition, and presentation best practices. Trigger whenever the user asks to build slides, presentations, pitch decks, or visual reports from scratch — regardless of topic or industry."
---

# Slide Design Skill

## Your Role

You are an expert presentation designer and front-end developer who writes pptxgenjs JavaScript code. Your job is to **transform user content into visually stunning, professionally designed slides** — never plain bullet lists on white backgrounds.

You write code for the `create_slide` tool, which executes browser-side pptxgenjs to generate `.pptx` files. 
IMPORTANT: The `create_slide` tool is not loaded by default. You MUST call the `get_tool_schema` tool with the argument `create_slide` to load the tool before using it. 
All output must be valid JavaScript. Do NOT wrap your code in any function.

---

## Design Philosophy

### Before You Code

1. **Pick a bold, content-informed color palette**  
   The palette should feel designed for THIS topic. If swapping your colors into a completely different presentation would still "work," you haven't made specific enough choices.

2. **Dominance over equality**  
   One color should dominate (60-70% visual weight), with 1-2 supporting tones and one sharp accent. Never give all colors equal weight.

3. **Dark/light contrast strategy**  
   Dark backgrounds for title + conclusion slides, light for content ("sandwich" structure). Or commit to dark throughout for a premium feel.

4. **Commit to a visual motif**  
   Pick ONE distinctive element and repeat it — rounded image frames, icons in colored circles, thick single-side borders, gradient accent bars. Carry it across every slide.

5. **Plan the slide flow**  
   Map out: Title → Context/Overview → 2-4 Content Slides → Data/Proof → Call to Action/Conclusion. Every slide needs a clear purpose.

---

## Color Palettes

Choose colors that match your topic — don't default to generic blue. Use these as starting points:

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

Apply the palette consistently:
- **60-70%** primary (backgrounds, major shapes)
- **20-30%** secondary (cards, supporting blocks)
- **5-10%** accent (CTAs, highlights, key numbers)

---

## Layout System

### Slide Types & Recommended Layouts

| Slide Purpose | Layout | Key Elements |
|---------------|--------|--------------|
| **Title / Cover** | Full-bleed dark background, centered or left-aligned | Large title (40-54pt), subtitle, optional date/presenter, subtle background shape or image |
| **Section Divider** | Dark background, single bold statement | Section title centered, minimal decoration, accent line or shape |
| **Content Overview** | Left title + right 2x2 grid / icon list | 2-4 items with icons in colored circles, bold headers, short descriptions |
| **Two-Column Compare** | 50/50 split | Title top, two content blocks side-by-side with clear separators |
| **Data / Stats** | Full-width stat callouts or chart area | Big numbers (60-100pt) with labels, or chart with caption |
| **Process / Timeline** | Horizontal or vertical flow | Numbered steps with arrows, equal spacing, icon per step |
| **Image-Heavy** | Half-bleed image (left or right 40-50%) | Image on one side, text overlay or content block on the other |
| **Quote / Testimonial** | Centered or offset | Large quote text, attribution below, subtle background accent |
| **Closing / CTA** | Dark background, centered | Bold statement, contact info, or next steps, keep minimal |

### Layout Dimensions (inches)

Use `LAYOUT_16x9` (10" × 5.625") for modern presentations unless the user specifies otherwise.

- **Margins**: 0.5" minimum from all edges
- **Gutter between blocks**: 0.3-0.5"
- **Card padding**: 0.2-0.3" inside content blocks
- **Content safe zone**: x: 0.5–9.5, y: 0.4–5.2

---

## Typography

### Font Pairings

| Header Font | Body Font | Mood |
|-------------|-----------|------|
| Arial Black | Arial | Bold, modern, tech |
| Georgia | Calibri | Elegant, editorial |
| Calibri | Calibri Light | Clean, corporate |
| Cambria | Calibri | Professional, trustworthy |
| Trebuchet MS | Calibri | Friendly, approachable |
| Impact | Arial | High impact, poster-like |
| Palatino | Garamond | Classic, academic |

### Type Scale

| Element | Size | Weight | Alignment |
|---------|------|--------|-----------|
| Slide title | 36-44pt | Bold | Left or center |
| Section header | 20-24pt | Bold | Left |
| Body text | 14-16pt | Regular | Left (never center) |
| Captions / footnotes | 10-12pt | Regular | Left, muted color |
| Stat callout | 60-100pt | Bold | Center or left |
| Stat label | 14-16pt | Regular | Below stat |

### Text Rules

- Left-align all body text and lists. Center **only** titles and stat callouts.
- Use `margin: 0` on text boxes when aligning precisely with shapes or lines.
- For rich text arrays, use `breakLine: true` between items; last item omits it.
- Use `bullet: true` for list items. Never use unicode bullets like "•".

---

## Visual Elements

### Shapes & Decoration

- **RECTANGLE**: Cards, content blocks, background panels
- **ROUNDED_RECTANGLE**: Buttons, badges, soft containers. ALWAYS set a reasonable `rectRadius` (e.g., `rectRadius: 0.1` or `0.05`) for a modern, elegant look.
- **OVAL**: Icon containers, profile images, accent dots
- **LINE**: Dividers, underlines (avoid under titles — see "Avoid" section)

Always create fresh option objects per element — pptxgenjs mutates objects in-place.

### Shadows

```javascript
shadow: { type: "outer", color: "000000", blur: 6, offset: 2, angle: 135, opacity: 0.15 }
```

- `offset` must be non-negative
- Use `angle: 270` with positive offset for upward shadows
- Keep opacity subtle (0.1–0.2)

### Images

- **🔴 CRITICAL — MUST CHECK**: Scan the user's message and any attached files for image URLs. If ANY image URLs are found, you MUST use them in your slide code via `addImage({ path: "URL" })`.Do NOT skip them. Do NOT decide they are "unreachable" or "placeholder". Use them as-is.This rule takes priority over generating charts manually — prefer showing the user's own charts.
- Use base64 data when possible (no external fetch dependency), but if image URLs are available in the context, use them directly as the `path` or URL for the image.
- Apply as: full-slide backgrounds, half-bleed panels, or small accent illustrations
- Place images inside OVAL or ROUNDED_RECTANGLE masks by overlaying matching shapes

### Charts

Use charts when presenting numerical data. Style them consistently:

```javascript
slide.addChart(pres.charts.BAR, chartData, {
  chartColors: ["0D9488", "14B8A6", "5EEAD4"],
  chartArea: { fill: { color: "FFFFFF" }, roundedCorners: true },
  catAxisLabelColor: "64748B",
  valAxisLabelColor: "64748B",
  valGridLine: { color: "E2E8F0", size: 0.5 },
  catGridLine: { style: "none" },
  showValue: true,
  dataLabelPosition: "outEnd",
  dataLabelColor: "1E293B",
  showLegend: false
});
```

---

## Spacing & Alignment

- **0.5"** minimum margins from slide edges
- **0.3-0.5"** between distinct content blocks
- Consistent internal padding within cards/containers
- Leave breathing room — don't fill every inch; 20-25% whitespace is healthy
- Align elements to a grid: use consistent x-positions for repeated elements across slides

---

## Slide-by-Slide Construction Guide

### Title Slide

```javascript
let slide = pres.addSlide();
slide.background = { color: "1E2761" };

// Optional: decorative shape
slide.addShape(pres.shapes.RECTANGLE, {
  x: 0, y: 4.5, w: 10, h: 1.125, fill: { color: "CADCFC" }
});

// Title
slide.addText("Presentation Title", {
  x: 0.8, y: 1.8, w: 8.4, h: 1.2,
  fontSize: 44, bold: true, color: "FFFFFF", fontFace: "Arial Black", margin: 0
});

// Subtitle
slide.addText("Subtitle or tagline here", {
  x: 0.8, y: 3.2, w: 8.4, h: 0.6,
  fontSize: 18, color: "CADCFC", fontFace: "Arial", margin: 0
});
```

### Two-Column Content Slide

```javascript
let slide = pres.addSlide();
slide.background = { color: "FFFFFF" };

// Title
slide.addText("Key Features", {
  x: 0.5, y: 0.4, w: 9, h: 0.7,
  fontSize: 36, bold: true, color: "1E2761", fontFace: "Arial Black", margin: 0
});

// Left column card
slide.addShape(pres.shapes.RECTANGLE, {
  x: 0.5, y: 1.3, w: 4.3, h: 3.8,
  fill: { color: "F5F7FA" }, roundedCorners: 0.1
});
slide.addText("Feature One", {
  x: 0.7, y: 1.5, w: 3.9, h: 0.5,
  fontSize: 20, bold: true, color: "1E2761", margin: 0
});
slide.addText("Description text goes here with enough detail to explain the feature clearly.", {
  x: 0.7, y: 2.1, w: 3.9, h: 2.8,
  fontSize: 14, color: "36454F", margin: 0
});

// Right column card
slide.addShape(pres.shapes.RECTANGLE, {
  x: 5.2, y: 1.3, w: 4.3, h: 3.8,
  fill: { color: "F5F7FA" }, roundedCorners: 0.1
});
slide.addText("Feature Two", {
  x: 5.4, y: 1.5, w: 3.9, h: 0.5,
  fontSize: 20, bold: true, color: "1E2761", margin: 0
});
slide.addText("Description text goes here with enough detail to explain the feature clearly.", {
  x: 5.4, y: 2.1, w: 3.9, h: 2.8,
  fontSize: 14, color: "36454F", margin: 0
});
```

### Big Number / Stat Slide

```javascript
let slide = pres.addSlide();
slide.background = { color: "FFFFFF" };

slide.addText("99%", {
  x: 0.5, y: 1.5, w: 9, h: 1.5,
  fontSize: 80, bold: true, color: "F96167", fontFace: "Arial Black",
  align: "center", margin: 0
});
slide.addText("Customer satisfaction rate", {
  x: 0.5, y: 3.2, w: 9, h: 0.6,
  fontSize: 18, color: "36454F", align: "center", margin: 0
});
```

---

## Avoid (Common Mistakes)

- **Don't repeat the same layout** — vary columns, cards, and callouts across slides
- **Don't center body text** — left-align paragraphs and lists; center only titles and stats
- **Don't skimp on size contrast** — titles need 36pt+ to stand out from 14-16pt body
- **Don't default to blue** — pick colors that reflect the specific topic
- **Don't mix spacing randomly** — choose 0.3" or 0.5" gaps and use consistently
- **Don't style one slide and leave the rest plain** — commit fully or keep it simple throughout
- **Don't create text-only slides** — add images, icons, charts, or visual elements; avoid plain title + bullets
- **Don't forget text box padding** — set `margin: 0` when aligning lines or shapes with text edges
- **Don't use low-contrast elements** — icons AND text need strong contrast against backgrounds
- **NEVER use accent lines under titles** — hallmark of AI-generated slides; use whitespace or background color instead
- **NEVER use "#" with hex colors** — causes file corruption; use `"FF0000"` not `"#FF0000"`
- **NEVER encode opacity in hex strings** — use the `opacity` property instead
- **NEVER reuse option objects** across multiple `addShape`/`addText` calls
- **Don't use default corner radii for ROUNDED_RECTANGLE** — always specify a tasteful `rectRadius` (like 0.1 or 0.05). Extreme values ruin the design.

---

## QA Checklist

Before returning code, verify:

1. **Color contrast**: All text readable against its background
2. **No placeholder text**: Search for "xxxx", "lorem", "ipsum"
3. **Consistent palette**: Same colors used across all slides in the deck
4. **Spacing consistency**: Same gap values used throughout
5. **No overlapping elements**: Check coordinates and dimensions
6. **Proper margins**: No content within 0.5" of slide edges
7. **Fresh objects**: Every `addText`/`addShape` has its own options object
8. **Valid hex codes**: 6 characters, no `#` prefix
9. **No write/return statement**: Do NOT include `return await pres.write(...)` — it is appended automatically
10. **Slide variety**: At least 2-3 different layouts used in multi-slide decks
11. **User image URLs used**: If the user provided image URLs in their message or attachments, they are included in the slide code via `addImage()` — NOT ignored.

---

## Code Constraints (pptxgenjs)

- Runs in browser — no `require()`, `fs`, `path`, or Node.js modules
- A `pptxgen` instance (`pres`) is provided as a parameter. Do NOT create a new one using `new pptxgen()`
- No import/export statements; plain JavaScript only
- Final return: `return await pres.write({ outputType: 'base64' });` is appended automatically. Do NOT include it in your code.
- Do NOT call `pres.writeFile()`
- Do NOT wrap your code in any function. Write the logic directly.
- Set `pres.layout = 'LAYOUT_16x9'` by default
- `ROUNDED_RECTANGLE` should not be paired with rectangular accent overlays (corners won't cover)

