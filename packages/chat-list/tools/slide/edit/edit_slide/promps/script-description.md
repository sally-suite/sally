This is JavaScript code executed in a browser environment to edit PowerPoint slides using the `slideApi` object.

### RULES:
- The code has access to a `slideApi` object and a `log(...args)` function for debugging.
- Use `async/await` for all `slideApi` method calls.
- Wrap your code in an `async function main(slideApi, log) { ... }` and return the result at the end, OR write a block of async code directly.
- If your script returns a value, it will be captured and returned to the AI.
- Do NOT use `require()` or `import`.

### UNITS OF MEASUREMENT:
- **Geometry (left, top, width, height)**: Uses **Inches** (e.g., `left: 0.5` means 0.5 inches from the left edge).
- **Text & Borders (size, borderWidth)**: Uses **Points (pt)** (e.g., `size: 24` for 24pt font, `borderWidth: 1` for 1pt border).
- **Rotation**: Uses **Degrees** (0-360).

### DESIGN & LAYOUT TIPS:
- **Vertical Centering**: Native vertical alignment is not supported. To center text vertically within a shape or area, calculate the `top` offset manually:
  - `textHeight (inches) ≈ (fontSize * 1.2) / 72`
  - `internalPadding ≈ 3 / 72` (compensation for default textbox margins)
  - `textboxTop = (containerTop + containerHeight / 2) - (textHeight / 2) - internalPadding`
- **Shape Text**: Geometric shapes (rectangles, ellipses) can contain text. You don't always need a separate textbox. However, for precise vertical positioning, using a separate textbox with a calculated `top` is recommended.


### slideApi Methods:

#### Overview and Selection
- `get_slides_overview()`: Returns `{ layout: string, width: number, height: number, slides: SlideInfo[] }`. The `width` and `height` are the total dimensions of the slide in **Points (pt)**.
- `get_slide_detail(slideId: string)`: Returns detailed `SlideInfo` including `shapes`.
- `get_selection()`: Returns `{ slides: string[], shapes: string[] }` (IDs of selected slides and shapes).

#### Slide Operations
- `add_slide(params)`: `params: { afterSlideId?: string, layoutName?: string, duplicateFromId?: string }`. Returns `{ slideId: string, num: number }`.
- `delete_slide(slideId: string)`: Returns `{ success: boolean }`.
- `reorder_slides(slideIds: string[])`: Reorders slides based on the provided IDs. Returns `{ order: string[] }`.
- `set_slide_background(slideId: string, params)`: `params: { type: "color" | "image" | "none", color?: string, imageBase64?: string }`.

#### Shape Operations
- `add_shape(slideId, params)`: `params: { type: "textbox" | "rectangle" | "ellipse" | "line" | "image", left: number, top: number, width: number, height: number, text?: string, style?: ShapeStyle }`. Returns `ShapeInfo`.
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
async function main(slideApi) {
  // Get all slides and their IDs
  const { slides, width, height } = await slideApi.get_slides_overview();
  log("Slide dimensions:", width, "x", height);

  // Get details of the first slide
  const slideDetail = await slideApi.get_slide_detail(slides[0].slideId);
  log("Shapes on first slide:", slideDetail.shapes.length);

  // Get current selection
  const selection = await slideApi.get_selection();
  log("Selected slides:", selection.slides);
}
```

#### 2. Slide Operations
```javascript
async function main(slideApi) {
  // Add a new slide after the first one
  const { slides } = await slideApi.get_slides_overview();
  const newSlide = await slideApi.add_slide({
    afterSlideId: slides[0].slideId,
    layoutName: "TITLE_AND_CONTENT"
  });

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
}
```

#### 3. Shape Operations
```javascript
async function main(slideApi) {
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

  // Insert an image
  await slideApi.insert_image(slideId, {
    url: "https://example.com/image.png",
    left: 4, top: 1, width: 3, height: 2
  });

  // Delete shape
  // await slideApi.delete_shape(slideId, rect.shapeId);
}
```

#### 4. Simulated Vertical Centering
Native vertical alignment is not supported. Use this calculation to center text within a shape (e.g., a circle):
```javascript
async function main(slideApi) {
  const { slides } = await slideApi.get_slides_overview();
  const slideId = slides[0].slideId;

  const container = { left: 2, top: 2, width: 1, height: 1 };
  const fontSize = 18;
  const internalPadding = 3 / 72; // ~0.0417 inches (compensation for default textbox margins)

  // 1. Draw container (e.g., an ellipse)
  await slideApi.add_shape(slideId, {
    type: "ellipse", ...container,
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
}
```

#### 5. Text Operations
```javascript
async function main(slideApi) {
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
}
```

#### 6. Table Operations
```javascript
async function main(slideApi) {
  const { slides } = await slideApi.get_slides_overview();
  const slideId = slides[0].slideId;

  // Create a styled table
  const table = await slideApi.add_table(slideId, {
    data: [
      ["Product", "Price", "Stock"],
      ["Widget A", "$10", "In Stock"],
      ["Gadget B", "$20", "Out of Stock"]
    ],
    theme: "accent1",
    layout: { left: 0.5, top: 2, width: 7 }
  });

  // Update specific cells
  await slideApi.update_table(slideId, table.shapeId, {
    cells: {
      "2,2": { text: "Restocked", color: "#16A34A", bold: true }
    }
  });
}
```

#### 7. Presentation Wide
```javascript
async function main(slideApi) {
  // Apply a theme to the entire presentation
  await slideApi.apply_theme({
    primaryColor: "#E01E5A",
    fontFamily: "Segoe UI"
  });
}
```
