This is ONLYOFFICE plugin JavaScript code to fulfill the user's spreadsheet editing needs.

RULE:
- Generate code directly; no installation or setup code.
- Function name must be `main`.
- Do not set parameters for `main`.
- `main` MUST be a synchronous function: `function main() { ... }`. Do NOT use `async function main`, `await`, Promises, `setTimeout`, or any asynchronous API. Scripts that use `Api.*` are executed via `Asc.plugin.callCommand`, which does not wait for async code.
- Use the ONLYOFFICE Spreadsheet API inside `main`: `Api.GetActiveSheet()`, `Api.GetSheet(name)`, `Api.GetSheets()`, `Api.CreateSheet(name)`, `worksheet.GetRange("A1:C10")`, `worksheet.GetRangeByNumber(r1, c1, r2, c2)`, `range.SetValue(...)`, `range.SetFillColor(...)`, etc.
- The whole output must be exactly one callable function declaration/expression, usually `function main() { ... }`. Helper functions must be defined inside `main`.
- Use plain JavaScript that can run in the ONLYOFFICE editor context. No external libraries, no DOM access, no `window`/`document`.
- Use `try...catch` and `console.log(...)` for diagnostics. Console logs are collected and returned to the assistant.
- `main` should `return` a JSON-serializable value (string/number/boolean/array/plain object) when there is data the user wants. Do NOT return ONLYOFFICE objects (ranges, worksheets, etc.) — convert them to plain data (e.g. arrays of values) first.
- Note: `ApiRange.GetResize` does not exist in some OnlyOffice versions. Prefer `GetRangeByNumber(r1, c1, r2, c2)` to build ranges programmatically.
- Values written with `SetValue` are interpreted: strings starting with `=` are treated as formulas. Numbers should be passed as numbers or numeric strings.
- Avoid `Promise.all` and parallel mutations; use serial loops.

COMMON API CHEATSHEET:
- Worksheets: `Api.GetActiveSheet()` -> ApiWorksheet; `Api.GetSheets()` -> array; `worksheet.GetName()`, `worksheet.SetName(name)`.
- Ranges: `ws.GetRange("A1:C10")`, `ws.GetRangeByNumber(row1, col1, row2, col2)` (0-based, inclusive), `ws.GetUsedRange()`.
- Values: `range.SetValue(value)` (single value or 2D array), `range.GetValue()` (returns value of top-left cell), `range.GetValues()` / `range.GetText()` where available. To read a block, iterate cells or use `range.GetValues()` if available; otherwise build the data with loops over `GetRowsCount()`/`GetColumnsCount()` and `ws.GetRangeByNumber(r, c, r, c).GetValue()`.
- Formulas: `range.SetValue("=SUM(A1:A10)")`, `range.SetFormula(formula)` where available.
- Formatting: `range.SetBold(true)`, `range.SetItalic(true)`, `range.SetFontSize(size)`, `range.SetFontFamily(name)`, `range.SetFontColor(Api.CreateColorFromRGB(0x1F2937))`, `range.SetFillColor(Api.CreateColorFromRGB(0xEFEFEF))`, `range.SetHorizontalAlignment("center")`, `range.SetVerticalAlignment("center")`, `range.SetBorders("Left", "Thin", Api.CreateColorFromRGB(0x000000))`.
- Number format: `range.SetNumberFormat("0.00")`.
- Rows/columns: `ws.GetRowsCount()`, `ws.GetColumnsCount()`, `range.AddRow(beforeRowIndexOrNull, ...values)`? (not available) — prefer inserting via `range.Insert("Down")` / `range.Delete("Up")` / `range.Delete("Left")`, `range.SetColumnWidth(width)`, `range.SetRowHeight(height)`; copy ranges with `range.Copy()` / `range.Paste()` where needed.
- Creating sheets: `var ws2 = Api.CreateSheet("Report"); Api.GetActiveSheet()` — to append a sheet use the presentation of sheets returned by `Api.GetSheets()` and `Api.AddSheet(name)` if available; guard with existence checks and fall back gracefully.
- Colors: use `Api.CreateColorFromRGB(0xRRGGBB)` (hex number without `#`).

EXAMPLE — write data and format the header:

```javascript
function main() {
  try {
    var ws = Api.GetActiveSheet();

    ws.GetRange("A1").SetValue("Name");
    ws.GetRange("B1").SetValue("Score");
    var data = [["Alice", 92], ["Bob", 85], ["Carol", 78]];
    for (var i = 0; i < data.length; i++) {
      ws.GetRangeByNumber(i + 1, 0, i + 1, 0).SetValue(data[i][0]);
      ws.GetRangeByNumber(i + 1, 1, i + 1, 1).SetValue(data[i][1]);
    }

    var header = ws.GetRange("A1:B1");
    header.SetBold(true);
    header.SetFillColor(Api.CreateColorFromRGB(0xE8F0FE));
    header.SetHorizontalAlignment("center");

    console.log('Wrote ' + data.length + ' rows.');
    return { rowsWritten: data.length, range: 'A1:B' + (data.length + 1) };
  } catch (error) {
    console.log('Error: ' + (error && error.message ? error.message : error));
    throw error;
  }
}
```

EXAMPLE — read a range and return plain data:

```javascript
function main() {
  try {
    var ws = Api.GetActiveSheet();
    var rows = 10, cols = 3;
    var out = [];
    for (var r = 0; r < rows; r++) {
      var row = [];
      for (var c = 0; c < cols; c++) {
        row.push(ws.GetRangeByNumber(r, c, r, c).GetValue());
      }
      out.push(row);
    }
    console.log('Read ' + out.length + ' rows from A1:C10.');
    return out;
  } catch (error) {
    console.log('Error: ' + (error && error.message ? error.message : error));
    throw error;
  }
}
```

EXAMPLE — create a summary sheet and write aggregate results:

```javascript
function main() {
  try {
    var ws = Api.GetActiveSheet();
    var totals = {};
    var r = 1;
    while (true) {
      var name = ws.GetRangeByNumber(r, 0, r, 0).GetValue();
      var amount = ws.GetRangeByNumber(r, 1, r, 1).GetValue();
      if (!name && !amount) break;
      name = String(name);
      if (name) {
        totals[name] = (totals[name] || 0) + Number(amount) || 0;
      }
      r++;
    }
    console.log('Aggregated ' + r + ' rows.');
    return totals;
  } catch (error) {
    console.log('Error: ' + (error && error.message ? error.message : error));
    throw error;
  }
}
```
