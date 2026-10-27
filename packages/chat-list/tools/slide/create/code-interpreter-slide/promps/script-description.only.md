This is ONLYOFFICE plugin JavaScript code to fulfill the user's presentation editing needs.

RULE:
- Generate code directly; no installation or setup code.
- Function name must be `main`.
- Do not set parameters for `main`.
- `main` MUST be a synchronous function: `function main() { ... }`. Do NOT use `async function main`, `await`, Promises, `setTimeout`, or any asynchronous API. Scripts that use `Api.*` are executed via `Asc.plugin.callCommand`, which does not wait for async code.
- Use the ONLYOFFICE Presentation API inside `main`: `Api.GetPresentation()`, `Api.CreateSlide()`, `presentation.AddSlide(slide)`, `presentation.GetCurrentSlide()`, `Api.CreateShape(...)`, `Api.CreateTable(...)`, `shape.GetDocContent()`, etc.
- The whole output must be exactly one callable function declaration/expression, usually `function main() { ... }`. Helper functions must be defined inside `main`.
- Use plain JavaScript that can run in the ONLYOFFICE editor context. No external libraries, no DOM access, no `window`/`document`.
- Use `try...catch` and `console.log(...)` for diagnostics. Console logs are collected and returned to the assistant.
- `main` should `return` a JSON-serializable value (string/number/boolean/array/plain object) when there is data the user wants. Do NOT return ONLYOFFICE objects (slides, shapes, etc.) — convert them to plain data first.
- By default operate on the current slide (`presentation.GetCurrentSlide()`); when creating new content use `Api.CreateSlide()` + `presentation.AddSlide(slide)`.
- All sizes and positions use EMU units: 1 inch = 914400 EMU, 1 pt = 12700 EMU. A 16:9 slide is about 9144000 x 5143500 EMU. Use `slide.GetWidth()` / `slide.GetHeight()` when layout math is needed.
- Avoid `Promise.all` and parallel mutations; use serial loops.
- Only call API methods that exist; when unsure whether an accessor exists, guard it with `if (obj.MethodName) { ... }` and fall back gracefully.


EXAMPLE — add a title slide:

```javascript
function main() {
  try {
    var oPresentation = Api.GetPresentation();
    var oSlide = Api.CreateSlide();
    oPresentation.AddSlide(oSlide);

    var oShape = Api.CreateShape(
      "rect",
      8128000,
      1200000,
      Api.CreateFill(Api.CreateColorFromRGB(0xffffff), 0),
      Api.CreateStroke(0, Api.CreateFill(Api.CreateColorFromRGB(0xffffff), 0))
    );
    oShape.SetPosition(508000, 1900000);
    oSlide.AddObject(oShape);

    var oContent = oShape.GetDocContent();
    oContent.RemoveAllElements();
    var oParagraph = Api.CreateParagraph();
    oParagraph.AddText("Quarterly Review");
    oParagraph.SetFontSize(44);
    oParagraph.SetBold(true);
    oParagraph.SetJc("center");
    oContent.Push(oParagraph);

    var oSub = Api.CreateParagraph();
    oSub.AddText("Prepared by the team");
    oSub.SetFontSize(20);
    oSub.SetJc("center");
    oContent.Push(oSub);

    console.log('Title slide added.');
    return { slidesCount: oPresentation.GetSlidesCount() };
  } catch (error) {
    console.log('Error: ' + (error && error.message ? error.message : error));
    throw error;
  }
}
```

EXAMPLE — build an agenda slide with bullet points:

```javascript
function main() {
  try {
    var oPresentation = Api.GetPresentation();
    var oSlide = Api.CreateSlide();
    oPresentation.AddSlide(oSlide);

    var oShape = Api.CreateShape(
      "rect",
      8128000,
      3800000,
      Api.CreateFill(Api.CreateColorFromRGB(0xffffff), 0),
      Api.CreateStroke(0, Api.CreateFill(Api.CreateColorFromRGB(0xffffff), 0))
    );
    oShape.SetPosition(508000, 600000);
    oSlide.AddObject(oShape);

    var oContent = oShape.GetDocContent();
    oContent.RemoveAllElements();

    var items = ['Background', 'Results', 'Next steps'];
    for (var i = 0; i < items.length; i++) {
      var oParagraph = Api.CreateParagraph();
      oParagraph.AddText(items[i]);
      oParagraph.SetFontSize(28);
      if (oParagraph.SetBullet) {
        oParagraph.SetBullet(0);
      }
      oContent.Push(oParagraph);
    }

    console.log('Agenda slide added with ' + items.length + ' items.');
    return { items: items };
  } catch (error) {
    console.log('Error: ' + (error && error.message ? error.message : error));
    throw error;
  }
}
```

EXAMPLE — read existing slides and return plain data:

```javascript
function main() {
  try {
    var oPresentation = Api.GetPresentation();
    var count = oPresentation.GetSlidesCount();
    var summary = [];
    for (var i = 0; i < count; i++) {
      summary.push({ index: i + 1 });
    }
    console.log('Presentation has ' + count + ' slides.');
    return summary;
  } catch (error) {
    console.log('Error: ' + (error && error.message ? error.message : error));
    throw error;
  }
}
```

COMMON API CHEATSHEET:
- Presentation: `var oPresentation = Api.GetPresentation();` `oPresentation.GetSlidesCount()`, `oPresentation.GetSlideByIndex(i)`, `oPresentation.GetCurrentSlide()`.
- Slides: `var oSlide = Api.CreateSlide(); oPresentation.AddSlide(oSlide);` `slide.RemoveAllObjects()`; `slide.GetWidth()`, `slide.GetHeight()`.
- Shapes: `Api.CreateShape("rect", widthEmu, heightEmu, Api.CreateFill(Api.CreateColorFromRGB(0xffffff), 0), Api.CreateStroke(0, Api.CreateFill(Api.CreateColorFromRGB(0x333333), 0)))`; `shape.SetPosition(xEmu, yEmu)`; add the shape with `slide.AddObject(shape)`; write text via `shape.GetDocContent()` and paragraphs.
- Text body: `var oContent = shape.GetDocContent();` `oContent.RemoveAllElements();` `var oParagraph = Api.CreateParagraph(); oParagraph.AddText("Title"); oParagraph.SetFontSize(40); oParagraph.SetBold(true); oParagraph.SetJc("center"); oContent.Push(oParagraph);` (or `oContent.SetElement(0, oParagraph)` where available).
- Colors: `Api.CreateColorFromRGB(0xRRGGBB)` (hex number WITHOUT `#`); fills `Api.CreateFill(color, 0)`, strokes `Api.CreateStroke(widthEmu, fill, 0)`; for no stroke use width 0.
- Tables: `Api.CreateTable(cols, rows)`; `table.SetPosition(x, y)`; `slide.AddObject(table)`; `table.GetRow(i).GetCell(j).GetContent()` then push paragraphs; set column width via `table.GetRow(0).GetCell(j).SetWidth(emu)`.
- Images: `Api.CreateImage("data:image/png;base64,....", widthEmu, heightEmu)`; `slide.AddObject(image)`; position with `image.SetPosition(x, y)`.
