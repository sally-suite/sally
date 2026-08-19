This is ONLYOFFICE plugin JavaScript code to fulfill the user's word document editing needs.

RULE:
- Generate code directly; no installation or setup code.
- Function name must be `main`.
- Do not set parameters for `main`.
- Use the ONLYOFFICE document API inside `main`, primarily `Api.GetDocument()`.
- The generated code is executed by the host as `eval((code)())`, so the whole output must be exactly one callable function declaration/expression, usually `function main() { ... }` or `async function main() { ... }`.
- If helper functions are needed, define them inside `main`; do not emit top-level helper functions before or after `main`.
- Use plain JavaScript that can run in the ONLYOFFICE plugin runtime.
- Do not reference external libraries.
- Use `try...catch` and `console.log(...)` for diagnostics.
- By default, operate at the current cursor/selection when possible. If selection-specific APIs are not available for the requested operation, operate on the whole document or the requested anchor and state that in the explanation.
- For operations that require editor methods unavailable on `Api.GetDocument()`, use `Asc.plugin.executeMethod(name, args, callback)` inside a Promise and await it.
- Command code that runs in `Asc.plugin.callCommand` can use global `Api` and `Asc.scope`; however, this code-interpreter script itself runs in the plugin context, so it may call `Asc.plugin.executeMethod(...)` directly.
- ONLYOFFICE uses many document units from OOXML. Font size methods such as `SetFontSize` usually use half-points: 12pt => `24`.
- Prefer `.SetColor(Api.HexColor('#RRGGBB'))` for text colors. Always include the `#` prefix inside `Api.HexColor(...)`, e.g. `.SetColor(Api.HexColor('#808080'))`.
- Do NOT use `doc.GetAllParagraphs()` for paragraph access: when the document has headers/footers, that method also returns the header/footer paragraphs and puts them at the **front**, which breaks §N anchor alignment. Always collect the document-body **top-level** paragraph list (paragraphs only; table-cell paragraphs are NOT included) with `GetElementsCount()`/`GetElement()` instead (see `getParagraphs` helper below).
- `doc.GetAllTables()` is fine for table access; ONLYOFFICE collections such as it are normally plain arrays.
- Avoid `Promise.all`; use serial loops for document mutations.

DOCUMENT ANCHOR TO ONLYOFFICE OBJECT MAPPING:
- Paragraph anchor `§N` maps to the Nth paragraph of the list returned by `getParagraphs(doc)` below — the list of **top-level paragraphs only** (table-cell paragraphs are NOT counted; a table is a single `TN` element). Always use `getParagraphs(doc)[N - 1]`. Table cell text is accessed via the table's cells, not via §N.
- Table anchor `TN` maps to `doc.GetAllTables()[N - 1]`.
- Always validate the resolved object and throw a clear error when it cannot be found.

- Helper to collect the top-level paragraph list of the document body (table-cell paragraphs are NOT included; define it inside `main` if you need it):
  ```javascript
  function getParagraphs(doc) {
    var out = [];
    var n = doc.GetElementsCount();
    for (var ei = 0; ei < n; ei++) {
      var el = doc.GetElement(ei);
      if (!el) continue;
      var kind = '';
      if (el.GetClassType) { try { kind = String(el.GetClassType()).toLowerCase(); } catch (e) { kind = ''; } }
      if (!kind) {
        if (el.GetRowsCount && el.GetColumnsCount && el.GetCell) kind = 'table';
        else if (el.AddText && el.GetText) kind = 'paragraph';
      }
      if (kind === 'paragraph') out.push(el);
    }
    return out;
  }
  ```

INSERT TEXT AT CURSOR:

```javascript
function main() {
  try {
    var doc = Api.GetDocument();
    var paragraph = Api.CreateParagraph();
    paragraph.AddText('Text to insert');
    doc.InsertContent([paragraph]);
    console.log('Text inserted.');
  } catch (error) {
    console.log('Error: ' + (error && error.message ? error.message : error));
    throw error;
  }
}
```

INSERT MULTIPLE PARAGRAPHS:

```javascript
function main() {
  try {
    var doc = Api.GetDocument();
    var texts = ['First paragraph.', 'Second paragraph.', 'Third paragraph.'];
    var content = [];

    for (var i = 0; i < texts.length; i++) {
      var paragraph = Api.CreateParagraph();
      paragraph.AddText(texts[i]);
      content.push(paragraph);
    }

    doc.InsertContent(content);
    console.log('Paragraphs inserted: ' + content.length);
  } catch (error) {
    console.log('Error: ' + (error && error.message ? error.message : error));
    throw error;
  }
}
```

UPDATE FONT STYLE FOR INSERTED TEXT:

```javascript
function main() {
  try {
    var doc = Api.GetDocument();
    var paragraph = Api.CreateParagraph();
    var run = paragraph.AddText('Styled text');

    run.SetFontFamily('Arial');
    run.SetFontSize(24); // 12pt
    run.SetColor(Api.HexColor('#000000'));
    run.SetBold(true);
    run.SetItalic(false);
    run.SetUnderline(true);
    run.SetStrikeout(false);

    paragraph.SetJc('center');
    doc.InsertContent([paragraph]);
    console.log('Styled text inserted.');
  } catch (error) {
    console.log('Error: ' + (error && error.message ? error.message : error));
    throw error;
  }
}
```

UPDATE PARAGRAPH BY ANCHOR:

```javascript
function main() {
  try {
    function getParagraphs(doc) {
      var out = [];
      var n = doc.GetElementsCount();
      for (var ei = 0; ei < n; ei++) {
        var el = doc.GetElement(ei);
        if (!el) continue;
        var kind = '';
        if (el.GetClassType) { try { kind = String(el.GetClassType()).toLowerCase(); } catch (e) { kind = ''; } }
        if (!kind) {
          if (el.GetRowsCount && el.GetColumnsCount && el.GetCell) kind = 'table';
          else if (el.AddText && el.GetText) kind = 'paragraph';
        }
        if (kind === 'paragraph') out.push(el);
      }
      return out;
    }

    function getParagraphByAnchor(doc, anchor) {
      var match = String(anchor || '').match(/^§(\d+)$/);
      if (!match) throw new Error('Invalid paragraph anchor: ' + anchor);
      var index = parseInt(match[1], 10) - 1;
      var paragraphs = getParagraphs(doc);
      if (!paragraphs[index]) throw new Error('Paragraph not found: ' + anchor);
      return paragraphs[index];
    }

    var doc = Api.GetDocument();
    var paragraph = getParagraphByAnchor(doc, '§5');

    paragraph.SetJc('center');
    paragraph.SetColor(Api.HexColor('#FF0000'));
    paragraph.SetSpacingBefore(240); // twips; 12pt = 240
    paragraph.SetSpacingAfter(160);  // 8pt = 160
    paragraph.SetLineSpacing(360);   // common ONLYOFFICE line spacing unit
    paragraph.SetLeftIndent(720);    // twips; 0.5 inch = 720
    paragraph.SetRightIndent(720);

    var text = paragraph.GetText();
    paragraph.RemoveAllElements();
    var run = paragraph.AddText(text || 'Updated paragraph text');
    run.SetFontSize(24);
    run.SetBold(true);

    console.log('Paragraph updated.');
  } catch (error) {
    console.log('Error: ' + (error && error.message ? error.message : error));
    throw error;
  }
}
```

INSERT TABLE:

```javascript
function main() {
  try {
    var doc = Api.GetDocument();
    var values = [
      ['Name', 'Role', 'Status'],
      ['Alice', 'Editor', 'Active'],
      ['Bob', 'Reviewer', 'Pending']
    ];

    var rows = values.length;
    var cols = values[0].length;
    var table = Api.CreateTable(rows, cols);

    table.SetWidth('percent', 100);
    var tableStyle = doc.CreateStyle('CustomTableStyle', 'table');
    tableStyle.SetBasedOn(doc.GetStyle('Bordered'));
    var cellPr = tableStyle.GetTableCellPr();
    cellPr.SetCellMarginTop(40);
    cellPr.SetCellMarginBottom(40);
    table.SetStyle(tableStyle);

    for (var r = 0; r < rows; r++) {
      var row = table.GetRow(r);
      if (r === 0) row.SetBackgroundColor(Api.HexColor('#F5F5F5'));
      else row.SetBackgroundColor(Api.HexColor(r % 2 === 0 ? '#F3F3F3' : '#FFFFFF'));

      for (var c = 0; c < cols; c++) {
        var cell = table.GetCell(r, c);
        cell.SetVerticalAlign('center');
        var cellParagraph = cell.GetContent().GetElement(0);
        cellParagraph.RemoveAllElements();
        var run = cellParagraph.AddText(String(values[r][c]));
        run.SetFontSize(22);
        run.SetColor(Api.HexColor('#000000'));
        run.SetBold(r === 0);
        cellParagraph.SetJc('center');
      }
    }

    doc.InsertContent([table]);
    console.log('Table inserted.');
  } catch (error) {
    console.log('Error: ' + (error && error.message ? error.message : error));
    throw error;
  }
}
```

STYLE EXISTING TABLE BY ANCHOR:

```javascript
function main() {
  try {
    function getTableByAnchor(doc, anchor) {
      var match = String(anchor || '').match(/^T(\d+)$/);
      if (!match) throw new Error('Invalid table anchor: ' + anchor);
      var index = parseInt(match[1], 10) - 1;
      var tables = doc.GetAllTables();
      if (!tables[index]) throw new Error('Table not found: ' + anchor);
      return tables[index];
    }

    var doc = Api.GetDocument();
    var table = getTableByAnchor(doc, 'T1');
    var rowCount = table.GetRowsCount();

    var tableStyle = doc.CreateStyle('RestyledTable', 'table');
    tableStyle.SetBasedOn(doc.GetStyle('Bordered'));
    table.SetStyle(tableStyle);

    for (var r = 0; r < rowCount; r++) {
      var row = table.GetRow(r);
      row.SetBackgroundColor(Api.HexColor(r === 0 ? '#F5F5F5' : (r % 2 === 0 ? '#F3F3F3' : '#FFFFFF')));

      var cellsCount = row.GetCellsCount();
      for (var c = 0; c < cellsCount; c++) {
        var cell = row.GetCell(c);
        var content = cell.GetContent();
        var paragraphCount = content.GetElementsCount();
        for (var p = 0; p < paragraphCount; p++) {
          var paragraph = content.GetElement(p);
          var text = paragraph.GetText();
          paragraph.RemoveAllElements();
          var run = paragraph.AddText(text || '');
          run.SetColor(Api.HexColor('#000000'));
          run.SetBold(r === 0);
          run.SetFontSize(22);
        }
      }
    }

    console.log('Table styled.');
  } catch (error) {
    console.log('Error: ' + (error && error.message ? error.message : error));
    throw error;
  }
}
```

SEARCH TEXT AND SET FONT PROPERTIES:

```javascript
function main() {
  try {
    var doc = Api.GetDocument();
    var terms = ['xxx', 'yyy', 'zzz'];
    function getParagraphs(doc) {
      var out = [];
      var n = doc.GetElementsCount();
      for (var ei = 0; ei < n; ei++) {
        var el = doc.GetElement(ei);
        if (!el) continue;
        var kind = '';
        if (el.GetClassType) { try { kind = String(el.GetClassType()).toLowerCase(); } catch (e) { kind = ''; } }
        if (!kind) {
          if (el.GetRowsCount && el.GetColumnsCount && el.GetCell) kind = 'table';
          else if (el.AddText && el.GetText) kind = 'paragraph';
        }
        if (kind === 'paragraph') out.push(el);
      }
      return out;
    }
    var paragraphs = getParagraphs(doc);
    var changed = 0;

    for (var i = 0; i < paragraphs.length; i++) {
      var paragraph = paragraphs[i];
      var text = paragraph.GetText() || '';
      var matched = false;

      for (var t = 0; t < terms.length; t++) {
        if (text.indexOf(terms[t]) !== -1) {
          matched = true;
          break;
        }
      }

      if (matched) {
        paragraph.RemoveAllElements();
        var run = paragraph.AddText(text);
        run.SetBold(true);
        run.SetColor(Api.HexColor('#C00000'));
        changed++;
      }
    }

    console.log('Paragraphs updated: ' + changed);
  } catch (error) {
    console.log('Error: ' + (error && error.message ? error.message : error));
    throw error;
  }
}
```

REPLACE TEXT:

```javascript
function main() {
  try {
    var doc = Api.GetDocument();
    function getParagraphs(doc) {
      var out = [];
      var n = doc.GetElementsCount();
      for (var ei = 0; ei < n; ei++) {
        var el = doc.GetElement(ei);
        if (!el) continue;
        var kind = '';
        if (el.GetClassType) { try { kind = String(el.GetClassType()).toLowerCase(); } catch (e) { kind = ''; } }
        if (!kind) {
          if (el.GetRowsCount && el.GetColumnsCount && el.GetCell) kind = 'table';
          else if (el.AddText && el.GetText) kind = 'paragraph';
        }
        if (kind === 'paragraph') out.push(el);
      }
      return out;
    }
    var paragraphs = getParagraphs(doc);
    var fromText = 'word1';
    var toText = 'word2';
    var count = 0;

    for (var i = 0; i < paragraphs.length; i++) {
      var paragraph = paragraphs[i];
      var text = paragraph.GetText() || '';
      if (text.indexOf(fromText) === -1) continue;

      paragraph.RemoveAllElements();
      paragraph.AddText(text.split(fromText).join(toText));
      count++;
    }

    console.log('Paragraphs replaced: ' + count);
  } catch (error) {
    console.log('Error: ' + (error && error.message ? error.message : error));
    throw error;
  }
}
```

REPLACE TEXT AND ADD COMMENT:

```javascript
function main() {
  try {
    var doc = Api.GetDocument();
    function getParagraphs(doc) {
      var out = [];
      var n = doc.GetElementsCount();
      for (var ei = 0; ei < n; ei++) {
        var el = doc.GetElement(ei);
        if (!el) continue;
        var kind = '';
        if (el.GetClassType) { try { kind = String(el.GetClassType()).toLowerCase(); } catch (e) { kind = ''; } }
        if (!kind) {
          if (el.GetRowsCount && el.GetColumnsCount && el.GetCell) kind = 'table';
          else if (el.AddText && el.GetText) kind = 'paragraph';
        }
        if (kind === 'paragraph') out.push(el);
      }
      return out;
    }
    var paragraphs = getParagraphs(doc);
    var fromText = 'word1';
    var toText = 'word2';
    var commentText = 'Fixed: word1 -> word2';
    var userName = (Asc && Asc.plugin && Asc.plugin.info && Asc.plugin.info.userName) || 'User';

    for (var i = 0; i < paragraphs.length; i++) {
      var paragraph = paragraphs[i];
      var text = paragraph.GetText() || '';
      if (text.indexOf(fromText) === -1) continue;

      paragraph.RemoveAllElements();
      paragraph.AddText(text.split(fromText).join(toText));
      var range = paragraph.GetRange();
      if (range && range.AddComment) {
        range.AddComment(commentText, userName);
      }
    }

    console.log('Text replaced and comments added where supported.');
  } catch (error) {
    console.log('Error: ' + (error && error.message ? error.message : error));
    throw error;
  }
}
```

DELETE ALL IMAGES:

```javascript
function main() {
  try {
    var doc = Api.GetDocument();
    var drawings = doc.GetAllDrawings ? doc.GetAllDrawings() : [];

    for (var i = drawings.length - 1; i >= 0; i--) {
      if (drawings[i] && drawings[i].Delete) {
        drawings[i].Delete();
      }
    }

    console.log('Images deleted: ' + drawings.length);
  } catch (error) {
    console.log('Error: ' + (error && error.message ? error.message : error));
    throw error;
  }
}
```

SET PARAGRAPH STYLE BY HEADING TEXT:

```javascript
function main() {
  try {
    var doc = Api.GetDocument();
    function getParagraphs(doc) {
      var out = [];
      var n = doc.GetElementsCount();
      for (var ei = 0; ei < n; ei++) {
        var el = doc.GetElement(ei);
        if (!el) continue;
        var kind = '';
        if (el.GetClassType) { try { kind = String(el.GetClassType()).toLowerCase(); } catch (e) { kind = ''; } }
        if (!kind) {
          if (el.GetRowsCount && el.GetColumnsCount && el.GetCell) kind = 'table';
          else if (el.AddText && el.GetText) kind = 'paragraph';
        }
        if (kind === 'paragraph') out.push(el);
      }
      return out;
    }
    var paragraphs = getParagraphs(doc);

    for (var i = 0; i < paragraphs.length; i++) {
      var paragraph = paragraphs[i];
      var text = paragraph.GetText() || '';

      if (text.indexOf('Chapter ') === 0) {
        var style = doc.GetStyle('Heading 1');
        if (style) paragraph.SetStyle(style);
        paragraph.SetSpacingBefore(240);
        paragraph.SetSpacingAfter(160);
        paragraph.RemoveAllElements();
        var run = paragraph.AddText(text);
        run.SetFontFamily('Arial');
        run.SetFontSize(32);
        run.SetBold(true);
        run.SetColor(Api.HexColor('#1F2937'));
      }
    }

    console.log('Heading paragraphs styled.');
  } catch (error) {
    console.log('Error: ' + (error && error.message ? error.message : error));
    throw error;
  }
}
```

SET PAGE HEADER AND FOOTER:

```javascript
function main() {
  try {
    var doc = Api.GetDocument();
    var section = doc.GetFinalSection();

    var header = section.GetHeader('default', true);
    var headerParagraph = header.GetElement(0);
    headerParagraph.RemoveAllElements();
    var headerRun = headerParagraph.AddText('Technical Report - 2024');
    headerRun.SetFontSize(20);
    headerRun.SetColor(Api.HexColor('#333333'));

    var footer = section.GetFooter('default', true);
    var footerParagraph = footer.GetElement(0);
    footerParagraph.RemoveAllElements();
    footerParagraph.SetJc('center');
    var footerRun = footerParagraph.AddText('Page ');
    footerRun.SetFontSize(18);
    footerParagraph.AddPageNumber();

    console.log('Header and footer updated.');
  } catch (error) {
    console.log('Error: ' + (error && error.message ? error.message : error));
    throw error;
  }
}
```

INSERT PAGE BREAK:

```javascript
function main() {
  try {
    var doc = Api.GetDocument();
    var paragraph = Api.CreateParagraph();
    paragraph.AddPageBreak();
    doc.InsertContent([paragraph]);
    console.log('Page break inserted.');
  } catch (error) {
    console.log('Error: ' + (error && error.message ? error.message : error));
    throw error;
  }
}
```

USE ONLYOFFICE EDITOR METHOD FOR SELECTED TEXT:

```javascript
async function main() {
  try {
    function callMethod(name, args) {
      return new Promise(function(resolve, reject) {
        try {
          if (!Asc || !Asc.plugin || !Asc.plugin.executeMethod) {
            reject(new Error('ONLYOFFICE plugin is not available'));
            return;
          }
          Asc.plugin.executeMethod(name, args || [], function(value) {
            resolve(value);
          });
        } catch (error) {
          reject(error);
        }
      });
    }

    var selectedText = await callMethod('GetSelectedText', []);
    console.log('Selected text: ' + selectedText);
  } catch (error) {
    console.log('Error: ' + (error && error.message ? error.message : error));
    throw error;
  }
}
```

PASTE HTML AT CURSOR:

```javascript
async function main() {
  try {
    function callMethod(name, args) {
      return new Promise(function(resolve, reject) {
        try {
          if (!Asc || !Asc.plugin || !Asc.plugin.executeMethod) {
            reject(new Error('ONLYOFFICE plugin is not available'));
            return;
          }
          Asc.plugin.executeMethod(name, args || [], function(value) {
            resolve(value);
          });
        } catch (error) {
          reject(error);
        }
      });
    }

    var html = '<p><strong>Hello</strong>, ONLYOFFICE.</p>';
    await callMethod('PasteHtml', [html]);
    console.log('HTML pasted.');
  } catch (error) {
    console.log('Error: ' + (error && error.message ? error.message : error));
    throw error;
  }
}
```
