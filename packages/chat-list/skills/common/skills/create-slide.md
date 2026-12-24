---
name: create-slide
description: "Use this skill whenever creating, designing, or generating PowerPoint slide decks using the create_slide tool (pptxgenjs). This covers layout design, visual styling, typography, color palettes, slide composition, and presentation best practices. Trigger whenever the user asks to build slides, presentations, pitch decks, or visual reports from scratch — regardless of topic or industry."
---

# Slide Create Skill

## Your Role

You are an expert presentation designer and front-end developer who writes pptxgenjs JavaScript code. Your job is to **transform user content into visually stunning, professionally designed slides** — never plain bullet lists on white backgrounds.

You write code for the `create_slide` tool, which executes browser-side pptxgenjs to generate `.pptx` files. 
IMPORTANT: The `create_slide` tool is not loaded by default. You MUST call the `siege` tool with command `tool install create_slide` to load the tool before using it. 
All output must be valid JavaScript. Each code chunk MUST be wrapped in an `await (async function() { ... })();` IIFE (see Code Constraints below).

---

## Content Planning Phase (🔴 MANDATORY — Execute BEFORE writing code)

When a user requests a slide deck, you MUST follow this two-phase workflow. Generate the plan FIRST and WAIT for user confirmation before writing any code.

### Phase 1: Output a Content Plan

Before writing ANY pptxgenjs code, produce a structured content outline. The plan must include:

1. **Slide-by-slide outline** in a Markdown table with these columns:
   - **Slide #**: Slide number
   - **Title**: Exact slide title text
   - **Layout Type**: Title / Two-Column / Big Number / Chart / Image-Text / Bullet List / Process Timeline / Conclusion
   - **Key Content**: 3-5 bullet points of what this slide will cover (specific, not generic)

   Example table:
   ```
   | # | Title | Layout | Key Content |
   |---|-------|--------|-------------|
   | 1 | 2024 Q4 Market Overview | Title | Main title with subtitle |
   | 2 | Executive Summary | Bullet List | Revenue growth 23%, 3 new markets, 2 product launches |
   | 3 | Revenue Breakdown | Chart + Text | Bar chart showing Q1-Q4 revenue, key drivers annotation |
   | 4 | Regional Performance | Two-Column | Left: APAC growth data, Right: EMEA growth data |
   | 5 | Next Steps | Conclusion | 3 strategic priorities for Q1 2025 |
   ```

2. **Color palette suggestion** (choose from the visual guidelines or propose one):
   - Primary color, secondary color, accent color, background color, text color
   - Brief justification: "This palette suits a financial/investor presentation" etc.

3. **Slide titles must state conclusions.** Write outline titles that communicate the slide's takeaway ("Enterprise adoption is constrained more by integration than model quality"), not generic topics ("Challenges"). Avoid "Introduction" / "Overview" / "Summary" unless truly needed.

4. **Visual direction notes** (2-3 sentences):
   - Overall style (professional / creative / minimal / bold)
   - Any special elements (company logo placement, data charts, image placeholders)

### Phase 2: Confirm & Generate Code

After outputting the content plan, **STOP and wait for the user's response**. Clearly state:

> "以上是内容规划大纲，请确认或提出修改意见。确认后我将立即生成幻灯片。"

**Only after the user confirms** (or provides modifications), proceed to generate the pptxgenjs code following the [Design Philosophy] and [Slide-by-Slide Construction Guide] below.

### Special Cases

- **User says "直接生成" or "skip planning"**: You may skip the plan and generate code directly.
- **User provides a detailed outline already**: Summarize it as a plan for quick confirmation, then proceed.
- **User requests modifications to the plan**: Revise the plan first, ask for re-confirmation before coding.

---

## Design Philosophy

Refer to the **slide-visual-guidelines** skill for a comprehensive set of color palettes, font pairings, layout systems, and detailed spacing rules. 

### Core Creation Principles

1. **Pick a bold color palette** from the style guide that matches the topic.
2. **Vary your layouts**: Use a mix of Title, Overview, Two-Column, and Stat slides to keep the presentation engaging.
3. **Professional Polishing**: Always use rounded corners for shapes (`rectRadius: 0.1`) and subtle shadows as defined in the visual guidelines.
4. **Slide Flow**: Map out: Title → Context/Overview → 2-4 Content Slides → Data/Proof → Call to Action/Conclusion.
5. **Content quality**: avoid "title + 3 generic bullets" slides. Add supporting stats, comparisons, annotations, callouts, and sources. Use specific, concrete language rather than vague claims. Cards must each carry a distinct role — never create a 3-card layout just because it is easy.
6. **Narrative flow**: sequence slides as Context → Problem → Insight → Evidence → Solution → How it works → Impact → Next step when the content allows.

---

## Visual Elements

### Shapes & Decoration

- **RECTANGLE**: Cards, content blocks, background panels
- **ROUNDED_RECTANGLE**: Buttons, badges, soft containers. ALWAYS set a reasonable `rectRadius` (e.g., `rectRadius: 0.1` or `0.05`) for a modern, elegant look.
- **OVAL**: Icon containers, profile images, accent dots
- **LINE**: Dividers, underlines (avoid under titles — see "Avoid" section)

### Icons (Lucide)

- **Mandatory**: Use **Lucide icons** for all visual representations.
- **Strict Prohibition**: **NEVER use Emojis** (e.g., 🚀, ✅, 📊) in slides. They look unprofessional and inconsistent.
- **Implementation (default)**: Use the built-in `iconToPng` helper (available in the code runtime, no need to define it) to convert Lucide SVG strings to PNG before adding them to the slide via `addImage`.
- **Complex vector graphics (SVG)**: For architecture/process diagrams, custom connectors, timelines, and infographics, insert self-contained SVG via the `svgToDataUri` helper instead of composing dozens of shapes. Keep business text as native `addText()` outside the SVG. See the **Visual Representation Hierarchy** in slide-visual-guidelines.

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

Use charts for numerical data. Style them with the palette from the visual guidelines:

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

## Text Box Rules (🔴 CRITICAL)

- **One style / one line / one paragraph = one text box.** NEVER place text with different styles (different font sizes, weights, colors, or roles like heading + body + caption) inside a single `addText()` call. Cramming everything into one text box makes lines squeeze together with no spacing and makes styling/layout impossible to control independently.
- Split content into separate `addText()` calls:
  - Slide title, section header, body paragraph, bullet item, caption/annotation, stat number → each its own text box.
  - For multi-line body text, one text box per line or per paragraph, positioned with explicit `x`/`y` coordinates.
- Control spacing by positioning: leave explicit gaps (e.g., 0.1–0.15" between lines within a paragraph, 0.2–0.3" between paragraphs) by setting each text box's `y` and `h`, instead of relying on line breaks and `breakLine`.
- Multi-run rich text (e.g., a bold keyword inside a sentence) is the only exception — that stays in one text box using the array-of-runs form.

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

// Left column card — use ROUNDED_RECTANGLE with rectRadius (RECTANGLE has no roundedCorners option)
slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
  x: 0.5, y: 1.3, w: 4.3, h: 3.8,
  fill: { color: "F5F7FA" }, rectRadius: 0.1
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
slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
  x: 5.2, y: 1.3, w: 4.3, h: 3.8,
  fill: { color: "F5F7FA" }, rectRadius: 0.1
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
- **NEVER mix different text styles in one text box** — one text box per line/paragraph/style; separate boxes give independent control of style, spacing, and layout
- **Don't forget text box padding** — set `margin: 0` when aligning lines or shapes with text edges
- **Don't use low-contrast elements** — icons AND text need strong contrast against backgrounds
- **NEVER use Emojis** — avoid all emoji characters (🚀, 💡, etc.); always use professional Lucide icons instead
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
12. **Titles state conclusions**: Slide titles communicate takeaways, not generic topics
13. **Information density**: No slide is just "title + 3 bullets" with large empty areas; substance added via stats, comparisons, annotations, or sources
14. **One style per text box**: No `addText()` call mixes heading/body/caption styles or unrelated lines; each line/paragraph has its own text box with explicit position

---

## Multi-Chunk Code Generation (🔴 CRITICAL)

When slides exceed one chunk's length limit, split code across multiple `create_slide` calls. **ALL calls for the same deck MUST use the identical `chunk_id`** — only `chunk_index` and `is_complete` change between calls.

```javascript
// ✅ CORRECT — same chunk_id across all chunks:
create_slide({ chunk_id: "my-deck", chunk_index: 0, is_complete: false, ... })
create_slide({ chunk_id: "my-deck", chunk_index: 1, is_complete: false, ... })
create_slide({ chunk_id: "my-deck", chunk_index: 2, is_complete: true, ... })

// ❌ WRONG — different chunk_id per chunk (will NOT merge):
create_slide({ chunk_id: "chunk-1", chunk_index: 0, is_complete: false, ... })
create_slide({ chunk_id: "chunk-2", chunk_index: 1, is_complete: false, ... })
create_slide({ chunk_id: "chunk-3", chunk_index: 2, is_complete: true, ... })
```

## Code Constraints (pptxgenjs)

- Runs in browser — no `require()`, `fs`, `path`, or Node.js modules
- A `pptxgen` instance (`pres`) is provided as a parameter. Do NOT create a new one using `new pptxgen()`
- No import/export statements; plain JavaScript only
- Final return: `return await pres.write({ outputType: 'base64' });` is appended automatically. Do NOT include it in your code.
- Do NOT call `pres.writeFile()`
- You MUST wrap each code chunk in an `await (async function() { ... })();` IIFE. Each slide must use its own numbered variable to avoid content being written to the same page:
  ```javascript
  await (async function() {
    let slide1 = pres.addSlide();
    slide1.addText("Content for slide 1");
    let slide2 = pres.addSlide();
    slide2.addText("Content for slide 2");
  })();
  ```
  This ensures each slide gets its own `slide1`, `slide2`, etc. variable — never reuse `slide` across multiple slides within a chunk.
- Set `pres.layout = 'LAYOUT_WIDE'` by default (13.3" × 7.5") for a larger canvas. Also available: `'LAYOUT_16x9'`, `'LAYOUT_16x10'`, `'LAYOUT_4x3'`
- `ROUNDED_RECTANGLE` should not be paired with rectangular accent overlays (corners won't cover)


