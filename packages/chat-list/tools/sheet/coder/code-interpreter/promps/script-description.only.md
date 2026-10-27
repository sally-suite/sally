This is ONLYOFFICE plugin JavaScript code to fulfill the user's spreadsheet editing needs.

RULE:
- Generate code directly; no installation or setup code.
- Function name must be `main`.
- Do not set parameters for `main`.
- `main` MUST be a synchronous function: `function main() { ... }`. Do NOT use `async function main`, `await`, Promises, `setTimeout`, or any asynchronous API. Scripts that use `Api.*` are executed via `Asc.plugin.callCommand`, which does not wait for async code.
- Use the ONLYOFFICE Spreadsheet API inside `main`: `Api.GetActiveSheet()`, `Api.GetSheet(name)`, `Api.GetSheets()`, `Api.AddSheet(name)`, `worksheet.GetRange("A1:C10")`, `worksheet.GetRangeByNumber(r1, c1, r2, c2)`, `range.SetValue(...)`, `range.SetFillColor(...)`, etc.
- The whole output must be exactly one callable function declaration/expression, usually `function main() { ... }`. Helper functions must be defined inside `main`.
- Use plain JavaScript that can run in the ONLYOFFICE editor context. No external libraries, no DOM access, no `window`/`document`.
- Use `try...catch` and `console.log(...)` for diagnostics. Console logs are collected and returned to the assistant.
- `main` should `return` a JSON-serializable value (string/number/boolean/array/plain object) when there is data the user wants. Do NOT return ONLYOFFICE objects (ranges, worksheets, etc.) — convert them to plain data (e.g. arrays of values) first.
- Note: `ApiRange.GetResize` does not exist in some OnlyOffice versions. Prefer `GetRangeByNumber(r1, c1, r2, c2)` to build ranges programmatically.
- FORBIDDEN (these methods do NOT exist in the ONLYOFFICE Spreadsheet API, never generate them): `Api.CreateSheet`, `range.SetHorizontalAlignment`, `range.SetVerticalAlignment`, `range.SetFontFamily`, `range.GetValues`, `range.AddRow`, `ws.GetRowsCount`, `ws.GetColumnsCount`, `Api.CreateColorFromRGB` (does NOT exist in the Spreadsheet API — using it makes `SetFillColor` receive an invalid color and cells render with a RED background; always use `Api.RGB(r, g, b)` or `Api.HexColor("#RRGGBB")` instead). Note `ws.GetRangeByNumber` DOES exist but its row/col indices are 0-based. Use the correct alternatives listed in the cheatsheet below.
- Values written with `SetValue` are interpreted: strings starting with `=` are treated as formulas. Numbers should be passed as numbers or numeric strings.
- Avoid `Promise.all` and parallel mutations; use serial loops.

COMMON API CHEATSHEET:
- Worksheets: `Api.GetActiveSheet()` -> ApiWorksheet; `Api.GetSheets()` -> array; `worksheet.GetName()`, `worksheet.SetName(name)`.
- Ranges: `ws.GetRange("A1:C10")`, `ws.GetRangeByNumber(row1, col1, row2, col2)` (0-based, inclusive), `ws.GetUsedRange()`.
- Values: `range.SetValue(value)` (single value or 2D array), `range.GetValue()` (single cell -> scalar; multi-cell range -> 2D array, so this is the primary way to read a block of data), `range.GetText()` (same shape but as display text).
- Formulas: `range.SetValue("=SUM(A1:A10)")`, `range.SetFormula(formula)` where available.
- Formatting: `range.SetBold(true)`, `range.SetItalic(true)`, `range.SetFontSize(size)`, `range.SetFontName(name)`, `range.SetFontColor(Api.RGB(31, 41, 55))`, `range.SetFillColor(Api.RGB(239, 239, 239))`, `range.SetAlignHorizontal("center")`, `range.SetAlignVertical("center")`, `range.SetBorders("Left", "Thin", Api.RGB(0, 0, 0))`. Colors MUST be created with `Api.RGB(r, g, b)` (three 0-255 numbers) or `Api.HexColor("#RRGGBB")`.
- Number format: `range.SetNumberFormat("0.00")`.
- Rows/columns: use `ws.GetUsedRange().GetRowsCount()` and `ws.GetUsedRange().GetColumnsCount()` (these methods are on ApiRange, NOT on ApiWorksheet); inserting/deleting rows: `range.Insert("Down")`; set sizes with `range.SetColumnWidth(width)`, `range.SetRowHeight(height)`; copy data by reading `GetValue()` and writing with `SetValue()` (there is no `range.Copy()`/`range.Paste()` pair to rely on).
- Creating sheets: `var ws2 = Api.AddSheet("Report");` (Api.AddSheet is the ONLY way to create a worksheet; `Api.CreateSheet` does NOT exist). It appends a new sheet to the workbook and returns the ApiWorksheet. Guard with `Api.GetSheet(name)` existence checks before creating to avoid duplicates.
- Colors: use `Api.RGB(r, g, b)` (three 0-255 numbers) or `Api.HexColor("#RRGGBB")`. `Api.CreateColorFromRGB` does NOT exist in the Spreadsheet API.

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
    header.SetFillColor(Api.RGB(232, 240, 254));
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

EXAMPLE — create a NEW sheet (guard against duplicates), write data, format and set column widths:

```javascript
function main() {
  try {
    var sheetName = 'Report';
    if (Api.GetSheet(sheetName)) {
      console.log('Sheet already exists: ' + sheetName);
      return { created: false };
    }
    var ws = Api.AddSheet(sheetName); // Api.AddSheet creates and returns the ApiWorksheet; Api.CreateSheet does NOT exist

    var header = ['Name', 'Amount'];
    var data = [['Alice', 12500], ['Bob', 9800]];
    for (var c = 0; c < header.length; c++) {
      ws.GetRangeByNumber(0, c, 0, c).SetValue(header[c]);
    }
    for (var r = 0; r < data.length; r++) {
      for (var col = 0; col < data[r].length; col++) {
        ws.GetRangeByNumber(r + 1, col, r + 1, col).SetValue(data[r][col]);
      }
    }

    var headerRange = ws.GetRangeByNumber(0, 0, 0, header.length - 1);
    headerRange.SetBold(true);
    headerRange.SetFillColor(Api.RGB(232, 240, 254)); // Api.RGB(r, g, b); Api.CreateColorFromRGB does NOT exist
    headerRange.SetAlignHorizontal('center'); // NOT SetHorizontalAlignment

    ws.GetRangeByNumber(0, 0, 0, 0).SetColumnWidth(12);
    ws.GetRangeByNumber(0, 1, 0, 1).SetColumnWidth(10);
    ws.GetRangeByNumber(1, 1, data.length, 1).SetNumberFormat('#,##0');

    return { created: true, sheet: ws.GetName(), rows: data.length };
  } catch (error) {
    console.log('Error: ' + (error && error.message ? error.message : error));
    throw error;
  }
}
```

EXAMPLE — workbook operations and formulas:

```javascript
function main() {
  try {
    // rename / activate / find a sheet
    var ws = Api.GetActiveSheet();
    ws.SetName('Data');
    ws.SetActive();

    // write a formula and use worksheet functions
    ws.GetRangeByNumber(10, 0, 10, 0).SetValue('Total');
    ws.GetRangeByNumber(10, 1, 10, 1).SetValue('=SUM(B2:B10)');
    // Or compute in code: Api.GetWorksheetFunction().SUM(...) returns a value directly

    // delete a sheet by name
    var tmp = Api.GetSheet('Temp');
    if (tmp) { tmp.Delete(); }

    return { done: true };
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
