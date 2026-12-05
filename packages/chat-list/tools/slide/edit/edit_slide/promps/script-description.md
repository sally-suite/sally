This is JavaScript code executed in a browser environment to edit PowerPoint slides using the `slideApi` object.

### RULES:
- The code has access to a `slideApi` object and a `log(...args)` function for debugging.
- Use `async/await` for all `slideApi` method calls.
- **DO NOT wrap your code in a function.** Write a block of async code directly.
- **Shape Restriction**: Although multiple shape types are supported ("textbox", "rectangle", "ellipse", "image", "roundRectangle"), currently generated code should **only use "rectangle"** for geometric shapes.
- **Immediate Execution**: Call this tool once for each slide or logical group of changes. This ensures the user sees progress slide-by-slide rather than waiting for a long script to finish.
- If your script returns a value, it will be captured and returned to the AI.
- Do NOT use `require()` or `import`.

### UNITS OF MEASUREMENT:
- **Geometry (left, top, width, height)**: Uses **Inches** (e.g., `left: 0.5` means 0.5 inches from the left edge).
- **Text & Borders (size, borderWidth)**: Uses **Points (pt)** (e.g., `size: 24` for 24pt font, `borderWidth: 1` for 1pt border).
- **Rotation**: Uses **Degrees** (0-360).

### LAYOUT DIMENSIONS (coordinates in inches):
- `LAYOUT_16x9`: 10" × 5.625" (default)
- `LAYOUT_16x10`: 10" × 6.25"
- `LAYOUT_4x3`: 10" × 7.5"
- `LAYOUT_WIDE`: 13.3" × 7.5"

### DESIGN & LAYOUT TIPS:
- **Vertical Centering (Shapes)**: Native vertical alignment for geometric shapes and textboxes is not supported. To center text vertically within a shape or area, calculate the `top` offset manually:
  - `textHeight (inches) ≈ (fontSize * 1.2) / 72`
  - `internalPadding ≈ 3 / 72` (compensation for default textbox margins)
  - `textboxTop = (containerTop + containerHeight / 2) - (textHeight / 2) - internalPadding`
- **Vertical Centering (Tables)**: Unlike shapes, table cells **do** support native vertical alignment via the `valign` property (`"top"`, `"middle"`, `"bottom"`). For professional-looking tables, it is recommended to set `valign: "middle"` in the `cellStyle`.
- **Shape Text**: Geometric shapes (currently only use "rectangle") can contain text. You don't always need a separate textbox. However, for precise vertical positioning in shapes, using a separate textbox with a calculated `top` is recommended.
- **Lines**: Use "rectangle" shapes to create lines. For a horizontal line, use a thin rectangle (e.g., `height: 0.02`). For a vertical line, use a narrow rectangle (e.g., `width: 0.02`). Set `fillColor` to the desired line color and `borderWidth: 0` to avoid double borders.
- **Table Backgrounds**: Tables do **not** support transparency and default to a white background. If you place a table on a colored background or shape, you **must** set `cellStyle: { background: "..." }` to the matching hex color (without "#") to ensure it blends in.
- **Image Aspect Ratio**: When inserting images via URL (e.g., `https://sally-image.app/79762_82jky6_hesqxe.png?w=800&h=600`), the `w` and `h` query parameters indicate the image's intrinsic dimensions. To display the image without distortion, calculate `width` and `height` that preserve the original aspect ratio:
  - `aspectRatio = w / h`
  - Choose a base dimension (e.g., `width: 4`), then compute `height = width / aspectRatio`
  - Or choose a `height`, then compute `width = height * aspectRatio`

### ICONS:

Use Lucide icons for visual enhancement. Icons are available in the global `lucide` object as SVG strings (e.g., `lucide.Search`, `lucide.AArrowDown`).

**Why Rasterize to PNG?**
- **Universal Compatibility**: Ensures icons render correctly across all PowerPoint versions and platforms.
- **Dynamic Coloring**: Lucide icons use `currentColor`. By replacing it in the SVG string before rasterization, we can support any hex color.

**How to Handle Icons:**
Use the following helper to convert SVG strings to PNG base64:

```javascript
/**
 * Converts a Lucide SVG string to a PNG base64 string
 * @param {string} svg - The SVG string (e.g., lucide.AArrowDown)
 * @param {string} color - Hex color (e.g., "#FF0000" or "FF0000")
 * @param {number} size - Resolution (default 256 for crispness)
 */
async function iconToPng(svg, color = "000000", size = 256) {
  return new Promise((resolve, reject) => {
    const hexColor = color.startsWith('#') ? color : `#${color}`;
    const styledSvg = svg
      .replace(/currentColor/g, hexColor)
      .replace(/width="\d+"/, `width="${size}"`)
      .replace(/height="\d+"/, `height="${size}"`);
    const blob = new Blob([styledSvg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, size, size);
      const dataUrl = canvas.toDataURL('image/png');
      URL.revokeObjectURL(url);
      resolve(dataUrl);
    };
    img.onerror = () => reject(new Error("Failed to render icon"));
    img.src = url;
  });
}

// Example usage:
const iconData = await iconToPng(lucide.AArrowDown, "#4472C4");
await slideApi.insert_image(slideId, {
  base64: iconData,
  left: 1, top: 1, width: 0.5, height: 0.5
});
```

### slideApi Methods:

#### Overview and Selection
- `get_slides_overview()`: Returns `{ layout: string, width: number, height: number, slides: SlideInfo[] }`. The `width` and `height` are the total dimensions of the slide in **Points (pt)**.
- `get_slide_detail(slideId: string)`: Returns detailed `SlideInfo` including `shapes`.
- `get_selection()`: Returns `{ slides: string[], shapes: string[] }` (IDs of selected slides and shapes).

#### Slide Operations
- `add_slide(params)`: `params: { afterSlideId?: string, layoutName?: string, duplicateFromId?: string }`. Returns `{ slideId: string, num: number }`.
- `delete_slide(slideId: string)`: Returns `{ success: boolean }`.
- `clear_slide(slideId: string)`: Clears all shapes from a slide. Returns `{ success: boolean }`.
- `reorder_slides(slideIds: string[])`: Reorders slides based on the provided IDs. Returns `{ order: string[] }`.
- `set_slide_background(slideId: string, params)`: `params: { type: "color" | "image" | "none", color?: string, imageBase64?: string }`.

#### Shape Operations
- `add_shape(slideId, params)`: `params: { type: "textbox" | "rectangle" | "ellipse" | "image" | "roundRectangle", left: number, top: number, width: number, height: number, text?: string, style?: ShapeStyle }`. Returns `ShapeInfo`.
- `update_shape(slideId, shapeId, params)`: `params: Partial<{ left, top, width, height, text, style }>`.
- `delete_shape(slideId, shapeId)`: Returns `{ success: boolean }`.
- `set_shape_style(slideId, shapeId, params: ShapeStyle)`: Set colors and borders.
- `set_shape_geometry(slideId, shapeId, params)`: `params: { left?, top?, width?, height?, rotation? }`.

#### Text Operations
- `set_text(slideId, shapeId, text: string, style?: TextStyleParams)`: Set content and optional style of a shape.
- `set_text_style(slideId, shapeId, params: TextStyleParams)`: Set text styling (can target specific paragraphs/runs if implemented).
- `find_replace_text(params)`: `params: { find: string, replace: string, slideIds?: string[], matchCase?: boolean }`.

#### Advanced Elements
- `insert_image(slideId, params)`: `params: { base64?, url?, left, top, width, height, altText? }`.
- `add_table(slideId, params)`: `params: FriendlyTableOptions`.
- `update_table(slideId, shapeId, options)`: `options: FriendlyTableUpdateOptions`.

#### Presentation Wide
- `apply_theme(params)`: `params: { slideIds?, primaryColor?, fontFamily? }`.

### Types Reference:
- `SlideInfo`: `{ slideId: string, num: number, shapes?: ShapeInfo[], texts?: string[] }`
- `ShapeInfo`: `{ shapeId: string, type: string, left, top, width, height, text?, style?: ShapeStyle }`
- `ShapeStyle`: `{ fillColor?, fillType? ("solid"|"none"|"transparent"), borderColor?, borderWidth?, borderStyle? ("solid"|"dash"|"none"), shadow?, opacity?, font?: { name?, color?, size?, bold?, italic?, underline? }, align? ("left"|"center"|"right"|"justify") }`
- `FriendlyTableOptions`: `{ data: string[][], layout?: { left, top, width, height }, theme?, hasHeader?, columns?: ColumnConfig[], rows?: RowConfig[], merges?: MergeArea[], cells?: Record<string, CellStyle>, cellStyle?: CellStyle }`
- `FriendlyTableUpdateOptions`: `{ cells?: Record<string, CellStyle & { text? }>, cellStyle?: CellStyle, layout?: Partial<{ left, top, width, height }>, data?: string[][] }`
- `CellStyle`: `{ bold?, italic?, fontSize? (pt), color?, background?, align?, valign? ("top"|"middle"|"bottom"), border?, padding? }`
- `ColumnConfig`: `{ width? (inches), align? ("left"|"center"|"right") }`
- `RowConfig`: `{ height? (inches) }`
- `MergeArea`: `{ row, col, rowSpan, colSpan }`
- `BorderShorthand`: `string` (e.g., "1 solid #CCCCCC", units: width in pt, type, color)
- `TextStyleParams`: `{ paragraphIndex?, runIndex?, font?: { name?, size?, bold?, italic?, color?, underline? }, align? ("left"|"center"|"right"|"justify") }`

### EXAMPLES:

#### 1. Overview and Selection
```javascript
// Get all slides and their IDs
const { slides, width, height } = await slideApi.get_slides_overview();
log("Slide dimensions:", width, "x", height);

// Get details of the first slide
const slideDetail = await slideApi.get_slide_detail(slides[0].slideId);
log("Shapes on first slide:", slideDetail.shapes.length);

// Get current selection
const selection = await slideApi.get_selection();
log("Selected slides:", selection.slides);
```

#### 2. Slide Operations
```javascript
// Add a new slide after the first one
const { slides } = await slideApi.get_slides_overview();
const newSlide = await slideApi.add_slide({
  afterSlideId: slides[0].slideId,
  layoutName: "TITLE_AND_CONTENT"
});

// Clear all shapes from the new slide (e.g., to start from a blank slate)
await slideApi.clear_slide(newSlide.slideId);

// Set background color
await slideApi.set_slide_background(newSlide.slideId, {
  type: "color",
  color: "#F0F0F0"
});

// Reorder slides (move first slide to end)
const allIds = slides.map(s => s.slideId);
const [first, ...rest] = allIds;
await slideApi.reorder_slides([...rest, first]);

// Delete the newly created slide
// await slideApi.delete_slide(newSlide.slideId);
```

#### 3. Shape Operations
```javascript
const { slides } = await slideApi.get_slides_overview();
const slideId = slides[0].slideId;

// Add a rectangle
const rect = await slideApi.add_shape(slideId, {
  type: "rectangle",
  left: 1, top: 1, width: 2, height: 1,
  text: "Click Me",
  style: { fillColor: "#0078D4", font: { color: "#FFFFFF", bold: true } }
});

// Update shape geometry
await slideApi.set_shape_geometry(slideId, rect.shapeId, {
  left: 1.5, top: 1.5
});

// Update multiple properties at once
await slideApi.update_shape(slideId, rect.shapeId, {
  text: "Updated Text",
  width: 3,
  style: { fillColor: "#228B22" }
});

// Set style individually
await slideApi.set_shape_style(slideId, rect.shapeId, {
  fillColor: "#FF0000",
  borderWidth: 2,
  borderStyle: "solid"
});

// Insert an image from URL with aspect ratio preservation
// URL format: https://sally-image.app/{id}.png?w={width}&h={height}
// Parse w and h from the URL to calculate dimensions that preserve the aspect ratio
const imageUrl = "https://sally-image.app/79762_82jky6_hesqxe.png?w=800&h=600";
const imgW = 800, imgH = 600; // extracted from URL query params
const aspectRatio = imgW / imgH; // 800/600 ≈ 1.333
const displayWidth = 4; // desired width in inches
const displayHeight = displayWidth / aspectRatio; // ≈ 3 inches
await slideApi.insert_image(slideId, {
  url: imageUrl,
  left: 4, top: 1,
  width: displayWidth,
  height: displayHeight
});

// Add a horizontal line (using a thin rectangle)
await slideApi.add_shape(slideId, {
  type: "rectangle",
  left: 1, top: 3, width: 2, height: 0.02,
  style: { fillColor: "#000000", borderWidth: 0 }
});

// Add a vertical line (using a narrow rectangle)
await slideApi.add_shape(slideId, {
  type: "rectangle",
  left: 3.5, top: 1, width: 0.02, height: 2,
  style: { fillColor: "#000000", borderWidth: 0 }
});

// Delete shape
// await slideApi.delete_shape(slideId, rect.shapeId);
```

#### 4. Simulated Vertical Centering
Native vertical alignment is not supported. Use this calculation to center text within a shape (e.g., a circle):
```javascript
const { slides } = await slideApi.get_slides_overview();
const slideId = slides[0].slideId;

const container = { left: 2, top: 2, width: 1, height: 1 };
const fontSize = 18;
const internalPadding = 3 / 72; // ~0.0417 inches (compensation for default textbox margins)

// 1. Draw container (using "rectangle" as per restriction)
await slideApi.add_shape(slideId, {
  type: "rectangle", ...container,
  style: { fillColor: "#FF5722" }
});

// 2. Calculate top for vertical center
// textHeight (inches) ≈ (fontSize * 1.2) / 72
const textHeight = (fontSize * 1.2) / 72;
const containerCenter = container.top + container.height / 2;
const textVisualCenter = textHeight / 2;
const textboxTop = containerCenter - textVisualCenter - internalPadding;

// 3. Add text centered horizontally and vertically
await slideApi.add_shape(slideId, {
  type: "textbox",
  left: container.left,
  top: textboxTop,
  width: container.width,
  height: textHeight,
  text: "8",
  style: { 
    font: { size: fontSize, color: "#FFFFFF", bold: true },
    align: "center"
  }
});
```

#### 5. Text Operations
```javascript
const selection = await slideApi.get_selection();
if (selection.shapes.length > 0) {
  const slideId = selection.slides[0];
  const shapeId = selection.shapes[0];

  // Change text content
  await slideApi.set_text(slideId, shapeId, "Updated Heading",{
    font: { size: 36, bold: true, color: "#222222", name: "Arial" },
    align: "center"
  });

  // Apply text styling
  await slideApi.set_text_style(slideId, shapeId, {
    font: { size: 36, bold: true, color: "#222222", name: "Arial" },
    align: "center"
  });
}

// Global find and replace
await slideApi.find_replace_text({
  find: "Old Project Name",
  replace: "New Project X"
});
```

#### 6. Table Operations
```javascript
const { slides } = await slideApi.get_slides_overview();
const slideId = slides[0].slideId;

// Create a styled table on a colored background
// First, create a background panel
await slideApi.add_shape(slideId, {
  type: "rectangle",
  left: 0.5, top: 1.5, width: 9, height: 3,
  style: { fillColor: "F2F2F2" } // Light gray background
});

// Create the table and match its background to the panel color
const table = await slideApi.add_table(slideId, {
  data: [
    ["Product", "Price", "Stock"],
    ["Widget A", "$10", "In Stock"],
    ["Gadget B", "$20", "Out of Stock"]
  ],
  layout: { left: 1, top: 2, width: 8 },
  cellStyle: { 
    background: "F2F2F2", // Match the background panel color
    color: "333333",      // Ensure high contrast
    fontSize: 12,
    valign: "middle"      // Center text vertically in cells
  }
});

// Update specific cells
await slideApi.update_table(slideId, table.shapeId, {
  cells: {
    "2,2": { text: "Restocked", color: "16A34A", bold: true }
  }
});
```

#### 7. Presentation Wide
```javascript
// Apply a theme to the entire presentation
await slideApi.apply_theme({
  primaryColor: "#E01E5A",
  fontFamily: "Segoe UI"
});
```
