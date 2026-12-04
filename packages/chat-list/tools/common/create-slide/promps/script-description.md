This is browser-side JavaScript code using the pptxgenjs library to create PowerPoint presentations (.pptx).

RULES:

- The code runs in a browser environment, NOT Node.js. Do NOT use `require()`, `fs`, `path`, or any Node-only modules.
- A `pptxgen` instance (`pres`) is provided as a parameter. Do NOT create a new one using `new pptxgen()`.
- Do NOT use import/export statements. Write plain JavaScript code.
- The final `return await pres.write({ outputType: 'base64' })` is appended automatically. Do NOT include it in your code.
- The helper functions `iconToPng` and `svgToDataUri` are built into the runtime. Call them directly — do NOT redefine them.
- Do NOT call `pres.writeFile()`.
- You MUST wrap each code chunk in an `await (async function() { ... })();` IIFE. This ensures that when multiple chunks are concatenated, any asynchronous operations (like loading icons) execute sequentially in the correct order. The `pres` instance is available globally.
- 🔴 CRITICAL: All chunks for the same slide deck MUST use the IDENTICAL `chunk_id` value. Do NOT change `chunk_id` between calls — only increment `chunk_index`. Different `chunk_id` values create separate stores that will never merge.

PPTXGENJS BEST PRACTICES:

1. NEVER use "#" with hex colors - causes file corruption:
   - ✅ `color: "FF0000"`
   - ❌ `color: "#FF0000"`

2. NEVER encode opacity in hex color strings. Use the `opacity` property instead:
   - ❌ `shadow: { color: "00000020" }`
   - ✅ `shadow: { color: "000000", opacity: 0.12 }`

3. Use `bullet: true` for lists. NEVER use unicode bullets like "•" (creates double bullets).

4. Use `breakLine: true` between array text items.

5. NEVER reuse option objects across multiple `addShape`/`addText` calls. PptxGenJS mutates objects in-place. Create fresh objects each time.

6. The presentation instance (`pres`) is already initialized. Use it directly.

7. Shadow `offset` must be non-negative. To cast a shadow upward, use `angle: 270` with a positive offset — do NOT use a negative offset.

8. Text boxes have internal margin by default. Set `margin: 0` when aligning text precisely with shapes or icons.

9. For multi-line text arrays, the last item does not need `breakLine: true`.
10. **NEVER use Emojis** (e.g., 🚀, ✅, 💡) in any text or as icons. Always use **Lucide icons** for visual elements.

SVG (SCALABLE VECTOR GRAPHICS):

- Small icons: use Lucide icons via the `iconToPng` helper — this is the default and most compatible path.
- Complex vector graphics (architecture diagrams, process flows, custom connectors, timelines, infographics): build a self-contained SVG string and insert it via `svgToDataUri`. Keep business text OUT of the SVG (`<text>` is not editable in PowerPoint) — draw boxes/arrows/shapes in SVG and add labels with native `slide.addText()`.

```javascript
// ⚠️ `svgToDataUri` is ALREADY DEFINED by the runtime — do NOT redefine it.
// SVG must have no external fonts, CSS, scripts, animations, or URLs.

// Example: a simple SVG diagram element
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <circle cx="12" cy="12" r="9" fill="none" stroke="#2563EB" stroke-width="2"/>
</svg>`;

slide.addImage({ data: svgToDataUri(svg), x: 1, y: 1, w: 0.35, h: 0.35 });
```

- Color rules differ: PptxGenJS properties use hex WITHOUT `#` (`color: "2563EB"`); SVG attributes use `#` (`stroke="#2563EB"`).
- Always keep the SVG `viewBox`. SVG colors may use `currentColor` replacement like iconToPng does.
- Preserve aspect ratio for all images; never distort.

CODE TEMPLATE:

```javascript
await (async function() {
  pres.layout = 'LAYOUT_WIDE';  // Default to wide (13.3"×7.5") for more space. Also available: 'LAYOUT_16x9', 'LAYOUT_16x10', 'LAYOUT_4x3'
  pres.author = 'Author Name';
  pres.title = 'Presentation Title';

  let slide1 = pres.addSlide();
  slide1.addText("Hello World!", { x: 0.5, y: 0.5, fontSize: 36, color: "363636" });

  let slide2 = pres.addSlide();
  slide2.addText("Second slide content", { x: 0.5, y: 0.5, fontSize: 36, color: "363636" });

  // Example async call for icons
  // const iconData = await iconToPng(lucide.Search, "000000");

  // NOTE: Do NOT include the write/return statement.
  // It is appended automatically after execution.
})();
```

TEXT & FORMATTING:

```javascript
// Basic text
slide.addText("Simple Text", {
  x: 1, y: 1, w: 8, h: 2, fontSize: 24, fontFace: "Arial",
  color: "363636", bold: true, align: "center", valign: "middle"
});

// Character spacing
slide.addText("SPACED TEXT", { x: 1, y: 1, w: 8, h: 1, charSpacing: 6 });

// Rich text arrays
slide.addText([
  { text: "Bold ", options: { bold: true } },
  { text: "Italic ", options: { italic: true } }
], { x: 1, y: 3, w: 8, h: 1 });

// Multi-line text (requires breakLine: true)
slide.addText([
  { text: "Line 1", options: { breakLine: true } },
  { text: "Line 2", options: { breakLine: true } },
  { text: "Line 3" }
], { x: 0.5, y: 0.5, w: 8, h: 2 });

// Text box with no margin for precise alignment
slide.addText("Title", {
  x: 0.5, y: 0.3, w: 9, h: 0.6, margin: 0
});
```

MATHEMATICAL FORMULAS (LaTeX):

```javascript
// LaTeX inline math: use $...$ or \(...\). Note the escaped backslashes in JS strings.
slide.addText("The quadratic formula is $x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$", {
  x: 1, y: 1, w: 8, h: 1, fontSize: 10
});

// LaTeX display math: use $$...$$ or \[...\]
slide.addText("$$E = mc^2$$", {
  x: 1, y: 2, w: 8, h: 1, fontSize: 10, align: "center"
});

// Within rich text arrays
slide.addText([
  { text: "Inline: $a^2 + b^2 = c^2$", options: { fontSize: 10 } },
  { text: "Display: $$\\int_{0}^{\\infty} e^{-x} dx = 1$$", options: { fontSize: 10, breakLine: true } }
], { x: 1, y: 1, w: 8, h: 2 });
```

- Use `$...$` or `\(...\)` for inline formulas.
- Use `$$...$$` or `\[...\]` for block/display formulas.
- LaTeX is supported as plain text within `addText()` calls.

LISTS & BULLETS:

```javascript
// Multiple bullets
slide.addText([
  { text: "First item", options: { bullet: true, breakLine: true } },
  { text: "Second item", options: { bullet: true, breakLine: true } },
  { text: "Third item", options: { bullet: true } }
], { x: 0.5, y: 0.5, w: 8, h: 3 });

// Sub-items
{ text: "Sub-item", options: { bullet: true, indentLevel: 1 } }

// Numbered lists
{ text: "First", options: { bullet: { type: "number" }, breakLine: true } }
```

SHAPES:

```javascript
slide.addShape(pres.shapes.RECTANGLE, {
  x: 0.5, y: 0.8, w: 1.5, h: 3.0,
  fill: { color: "FF0000" }, line: { color: "000000", width: 2 }
});

slide.addShape(pres.shapes.OVAL, { x: 4, y: 1, w: 2, h: 2, fill: { color: "0000FF" } });

slide.addShape(pres.shapes.LINE, {
  x: 1, y: 3, w: 5, h: 0, line: { color: "FF0000", width: 3, dashType: "dash" }
});

// With transparency
slide.addShape(pres.shapes.RECTANGLE, {
  x: 1, y: 1, w: 3, h: 2,
  fill: { color: "0088CC", transparency: 50 }
});

// With shadow (offset must be non-negative!)
slide.addShape(pres.shapes.RECTANGLE, {
  x: 1, y: 1, w: 3, h: 2,
  fill: { color: "FFFFFF" },
  shadow: { type: "outer", color: "000000", blur: 6, offset: 2, angle: 135, opacity: 0.15 }
});
```

IMAGES:

```javascript
// From URL
slide.addImage({ path: "https://example.com/image.jpg", x: 1, y: 1, w: 5, h: 3 });

// From base64 (preferred, no external fetch)
slide.addImage({
  data: "image/png;base64,iVBORw0KGgo...",
  x: 1, y: 1, w: 5, h: 3
});
```

IMAGES WITH ASPECT RATIO

When context provides an image path (e.g., `/images/abc123_def456.png`), use that path **directly** as the `path` parameter in `addImage`. The system will resolve the image automatically at export time.

**Extracting dimensions:**
Width/height info may be provided in the context in two formats:
1. **Query params**: e.g., `?w=800&h=600`
2. **Filename pattern**: e.g., `xxx_w_22_h_44.png`

Extract `w` and `h` from whichever format is given, calculate the aspect ratio, then compute display dimensions that preserve it.

```javascript
// Example: parse w/h from query params
const imageUrl = "/images/79762_hesqxe.png?w=800&h=600";
const imgW = 800, imgH = 600; // extracted from query params
const aspectRatio = imgW / imgH;
const displayWidth = 4; // desired width in inches
const displayHeight = displayWidth / aspectRatio;

slide.addImage({
  path: imageUrl,
  x: 0.5, y: 0.8, w: displayWidth, h: displayHeight
});

// Or from filename pattern: xxx_w_22_h_44.png
// const imgW = 22, imgH = 44;
```

**Key points:**
- Use the original path from context without modification.
- Extract `w` and `h` from wherever they are provided (query params or filename).
- Always preserve aspect ratio to avoid image distortion.
- For images without dimension info, set explicit `w` and `h` values in inches.

ICONS:

Use Lucide icons for visual enhancement. Icons are available in the global `lucide` object as SVG strings (e.g., `lucide.Search`, `lucide.AArrowDown`). **STRICTLY FORBIDDEN**: Never use Emojis (e.g., 🚀, ✅) in slides; always use these Lucide icons instead.

**Why Rasterize to PNG?**
- **Universal Compatibility**: Ensures icons render correctly across all PowerPoint versions and platforms, avoiding issues with direct SVG rendering.
- **Dynamic Coloring**: Lucide icons use `currentColor`. By replacing it with a specific hex color in the SVG string before rasterization, we can create icons in any color.

**How to Handle Icons:**
🟢 The `iconToPng` helper is **already built into the runtime environment** (injected alongside `pres`). You can call it directly — do **NOT** redefine it and do **NOT** paste its implementation into your code.

Signature: `iconToPng(svg, color = "000000", size = 256)` — returns a `Promise<string>` with a PNG data URI.

```javascript
// Example: Add Icon to Slide (no definition needed — just call it)
const iconData = await iconToPng(lucide.CheckCircle, "4472C4");
slide.addImage({
  data: iconData,
  x: 1, y: 1, w: 0.5, h: 0.5  // Size in inches
});
```

**Note**: Use size 256 or higher for crisp icons. The `size` parameter controls the rasterization resolution, while `w` and `h` control the display size on the slide.


TABLES:

```javascript
slide.addTable([
  ["Header 1", "Header 2"],
  ["Cell 1", "Cell 2"]
], {
  x: 1, y: 1, w: 8, h: 2,
  border: { pt: 1, color: "999999" }, fill: { color: "F1F1F1" }
});
```

CHARTS:

```javascript
// Bar chart
slide.addChart(pres.charts.BAR, [{
  name: "Sales", labels: ["Q1", "Q2", "Q3", "Q4"], values: [4500, 5500, 6200, 7100]
}], {
  x: 0.5, y: 0.6, w: 6, h: 3, barDir: 'col',
  showTitle: true, title: 'Quarterly Sales'
});

// Modern styled chart
slide.addChart(pres.charts.BAR, chartData, {
  x: 0.5, y: 1, w: 9, h: 4, barDir: "col",
  chartColors: ["0D9488", "14B8A6", "5EEAD4"],
  chartArea: { fill: { color: "FFFFFF" }, roundedCorners: true },
  catAxisLabelColor: "64748B",
  valAxisLabelColor: "64748B",
  valGridLine: { color: "E2E8F0", size: 0.5 },
  catGridLine: { style: "none" },
  showValue: true,
  dataLabelPosition: "outEnd",
  dataLabelColor: "1E293B",
  showLegend: false,
});
```

SLIDE BACKGROUNDS:

```javascript
// Solid color
slide.background = { color: "F1F1F1" };

// Image from URL
slide.background = { path: "https://example.com/bg.jpg" };

// Image from base64
slide.background = { data: "image/png;base64,iVBORw0KGgo..." };
```

SLIDE MASTERS:

```javascript
pres.defineSlideMaster({
  title: 'TITLE_SLIDE', background: { color: '283A5E' },
  objects: [{
    placeholder: { options: { name: 'title', type: 'title', x: 1, y: 2, w: 8, h: 2 } }
  }]
});

let titleSlide = pres.addSlide({ masterName: "TITLE_SLIDE" });
titleSlide.addText("My Title", { placeholder: "title" });
```

LAYOUT DIMENSIONS (coordinates in inches):

- `LAYOUT_16x9`: 10" × 5.625" (default)
- `LAYOUT_16x10`: 10" × 6.25"
- `LAYOUT_4x3`: 10" × 7.5"
- `LAYOUT_WIDE`: 13.3" × 7.5"

AVAILABLE SHAPES:

- `pres.shapes.RECTANGLE`
- `pres.shapes.OVAL`
- `pres.shapes.LINE`

AVAILABLE CHARTS:

- `pres.charts.BAR`
- `pres.charts.LINE`
- `pres.charts.PIE`
- `pres.charts.DOUGHNUT`
- `pres.charts.SCATTER`
- `pres.charts.BUBBLE`
- `pres.charts.RADAR`

IMPORTANT REMINDERS:

- Do NOT use `require("pptxgenjs")` or any import statement.
- Do NOT use `pres.writeFile()`.
- The `return await pres.write({ outputType: 'base64' })` call is appended automatically. Do NOT include it in your code.
- Always create fresh option objects for each element call.
- Use 6-character hex colors without the "#" prefix.
- Set `margin: 0` for precise text alignment with shapes.
