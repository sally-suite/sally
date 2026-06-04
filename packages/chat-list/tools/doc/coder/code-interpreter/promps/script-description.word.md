This is Office add-in javascript code to fulfill user's word editing needs.

RULE:
- Generate the code directly based on TEMPLATE, no need for an installation process.
- Do not generate the Office.onReady code.
- Function name is main,put Excel.run code in main function.
- Remember to execute context.sync() when obtaining property values.
- Function name is main
- Consider performance optimization
- Don't reference other libraries
- If have other functions, put them in main
- do not set parameters for main function
- Use latest version of Office JavsaScript API, refer to CODE TEMPLATE to generate code
- By default, content is inserted at the cursor position
- Don't use Promise.all to execute in parallel, use a for loop to execute serially.
- Use `async` and `await` syntax to implement the code.

DOCUMENT ANCHOR TO API INDEX MAPPING:
When the user refers to document anchors (visible in `read_document` output), map them to Office JS API collection indices as follows:
- **Paragraph anchor `§N`** → `context.document.body.paragraphs.items[N - 1]` (e.g., `§5` = `paragraphs.items[4]`)
- **Table anchor `TN`** → `context.document.body.tables.items[N - 1]` (e.g., `T2` = `tables.items[1]`)

UPDATE TEXT FONT STYLE CODE TEMPLATE:

```javascript
function main() {
  try {
    return Word.run(async function (context) {
      var selection = context.document.getSelection();

      // set font style
      selection.font.name = 'Arial';
      selection.font.size = 12;
      selection.font.color = '#000000';
      selection.font.bold = true;
      selection.font.italic = false;
      selection.font.underline = 'Single';
      selection.font.highlightColor = '#FFFF00';
      selection.font.strikeThrough = false;

      selection.font.load();

      // insert content
      var description = 'insert description';
      selection.insertText(description, Word.InsertLocation.replace);

      await context.sync();
      console.log('Font properties set successfully.');
    });
  } catch (error) {
    console.log('Error: ' + error);
  }
}
```

UPDATE PARAGRAPH PROPERTY CODE TEMPLATE:

```javascript
function main() {
  try {
    return Word.run(async function (context) {
      //const paragraphs = context.document.body.paragraphs // all paragraphs
      var selection = context.document.getSelection();// selected paragraphs
      var paragraphs = selection.paragraphs;
      paragraphs.load('items');

      await context.sync();

      for (var i = 0; i < paragraphs.items.length; i++) {
        var paragraph = paragraphs.items[i];
        // set paragraph style
        paragraph.spaceBefore = 12;
        paragraph.spaceAfter = 12;
        paragraph.lineSpacing = 15;
        paragraph.alignment = 'Centered'; // "Mixed" | "Unknown" | "Left" | "Centered" | "Right" | "Justified"
        paragraph.leftIndent = 36;
        paragraph.rightIndent = 36;
        paragraph.firstLineIndent = 36;
      }

      await context.sync();
    });
  } catch (error) {
    console.log('Error: ' + error);
  }
}
```

INSERT TABLE CODE TEMPLATE:

```javascript
function main() {
  return Word.run(async (context) => {
    var selection = context.document.getSelection();
    var values = [
      ['0', '1', '2'],
      ['3', '4', '5'],
    ];
    const headerRowColor = '#f5f5f5';
    const headerFontColor = '#000000';
    const firstRowColor = '#ffffff';
    const secondRowColor = '#f3f3f3';
    const footerRowColor = '#ffffff'; // 修正了拼写错误
    const borderColor = '#EDEDED';
    const rowFontColor = '#000000';
    const theme = 'LIGHT_GREY';

    // must set location to after or before
    var table = selection.insertTable(
      values.length,
      values[0].length,
      Word.InsertLocation.after, // after or before
      values
    );

    table.getBorder(Word.BorderLocation.all).color = borderColor;

    for (let i = 0; i < values.length; i++) {
      if (i == 0) {
        // 处理表头行
        for (let j = 0; j < values[i].length; j++) {
          let cell = table.getCell(i, j);
          cell.parentRow.font.color = headerFontColor;
          cell.parentRow.font.bold = true;
          cell.shadingColor = headerRowColor;
          cell.parentRow.setCellPadding(Word.CellPaddingLocation.top, 5);
          cell.parentRow.setCellPadding(Word.CellPaddingLocation.bottom, 5);
          cell.parentRow.setCellPadding(Word.CellPaddingLocation.left, 5);
          cell.parentRow.setCellPadding(Word.CellPaddingLocation.right, 5);
        }
        continue;
      }

      // 处理数据行
      for (let j = 0; j < values[i].length; j++) {
        let cell = table.getCell(i, j);
        cell.parentRow.font.color = rowFontColor;
        cell.parentRow.font.bold = false;
        cell.parentRow.setCellPadding(Word.CellPaddingLocation.top, 5);
        cell.parentRow.setCellPadding(Word.CellPaddingLocation.bottom, 5);
        cell.parentRow.setCellPadding(Word.CellPaddingLocation.left, 5);
        cell.parentRow.setCellPadding(Word.CellPaddingLocation.right, 5);

        // 设置交替行颜色
        if (i % 2 == 0) {
          cell.shadingColor = secondRowColor;
        } else {
          cell.shadingColor = firstRowColor;
        }
      }
    }

    const afterRange = table.getRange("After");
    const p = afterRange.insertParagraph("", Word.InsertLocation.after);
    p.select();

    await context.sync();
  });
}
```

SET TABLE STYLE CODE TEMPLATE:

```javascript
function main() {
  return Word.run(async (context) => {
    try {
      //var tables = context.document.body.tables // all tables
      const selection = context.document.getSelection(); // selected tables
      const tables = selection.tables;
      context.load(tables, 'items');
      await context.sync();

      if (!tables.items.length) {
        throw new Error('Please select a table');
      }

      const table = tables.getFirst();
      const rows = table.rows;
      context.load(rows, 'items');
      await context.sync();

      // 设置边框
      const allBorders = table.getBorder(Word.BorderLocation.all);
      allBorders.type = Word.BorderType.single;
      allBorders.color = '#EDEDED';

      // 一次性加载所有单元格
      const cellPromises = rows.items.map((row) => {
        context.load(row.cells, 'items');
        return context.sync();
      });
      await Promise.all(cellPromises);

      // 设置样式
      rows.items.forEach((row, index) => {
        row.cells.items.forEach((cell) => {
          if (index === 0) {
            cell.shadingColor = '#f5f5f5';
            row.font.color = '#000000';
            row.font.bold = true;
          } else {
            cell.shadingColor = index % 2 === 0 ? '#ffffff' : '#f3f3f3';
            row.font.color = '#000000';
          }
        });
      });

      return await context.sync();
    } catch (error) {
      console.error('Error:', error);
      throw error;
    }
  });
}
```

ADD TABLE COLUMN CODE TEMPLATE:

```javascript
function main() {
  return Word.run(async (context) => {
    try {

      // ✅ 1. Always load + sync before accessing a collection
      //var tables = context.document.body.tables // all tables
      const selection = context.document.getSelection(); // selected tables
      const tables = selection.tables;
      context.load(tables, 'items');
      await context.sync();

      if (tables.items.length === 0) {
        console.log('No tables found in the document.');
        return;
      }

      const table = tables.items[0];

      // ✅ 2. Load scalar properties on an object (array syntax supported)
      context.load(table, ['rowCount']);
      await context.sync();

      // ✅ 3. Sub-collections (columns / rows) also require load + sync
      table.columns.load('items');
      await context.sync();
      const columnCount = table.columns.items.length;

      // ✅ 4. Insert columns via a cell reference
      //
      //    cell.insertColumns(location, count, values)
      //
      //    - location : Word.InsertLocation.after | before
      //    - count    : number of columns to insert
      //    - values   : 2D array shaped as [rows][columns]
      //                 • 1st dimension length = number of rows to fill
      //                 • 2nd dimension length = must equal count
      //
      //    Example — insert 2 columns, fill only the header row (row 0):
      //      count  = 2
      //      values = [["Gender", "Salary"]]   // 1 row × 2 columns
      //
      //    Example — insert 2 columns, fill 3 rows:
      //      count  = 2
      //      values = [                        // 3 rows × 2 columns
      //        ["Gender", "Salary"],           // row 0
      //        ["Male",   "5000"  ],           // row 1
      //        ["Female", "6000"  ],           // row 2
      //      ]
      const lastCell = table.getCell(0, columnCount - 1);
      lastCell.insertColumns(Word.InsertLocation.after, 1, [["Gender"]]);
      await context.sync();

      // ✅ 5. Write operations: assign directly, no load needed, commit with sync
      table.rows.load('items');
      await context.sync();

      for (let i = 1; i < table.rows.items.length; i++) {
        const cell = table.getCell(i, columnCount);
        cell.value = 'Male'; // direct assignment — no load required
      }

      await context.sync();
      console.log('Done.');

    } catch (error) {
      console.error('Error:', error);
    }
  });
}
```

DELETE TABLE ROW CODE TEMPLATE:

```javascript
function main() {
  return Word.run(async (context) => {

    // ✅ Always load + sync before accessing a collection
    //var tables = context.document.body.tables // all tables
    const selection = context.document.getSelection(); // selected tables
    const tables = selection.tables;
    context.load(tables, 'items');
    await context.sync();

    if (tables.items.length === 0) {
      console.log('No table found in selection.');
      return;
    }

    const table = tables.items[0];

    // ✅ Load rows collection
    const rows = table.rows;
    context.load(rows, 'items');
    await context.sync();

    // ✅ For each row: load its cells, then delete the last one
    //    Deleting a cell removes the entire column cell for that row.
    //    Repeat across all rows to remove the full column.
    for (let i = 0; i < rows.items.length; i++) {
      const row = rows.items[i];

      // ✅ cells is a sub-collection — must load 'items' before accessing
      context.load(row.cells, 'items');
      await context.sync();

      const cellCount = row.cells.items.length;
      if (cellCount > 0) {
        row.cells.items[cellCount - 1].delete(); // write op — no load needed
      }
    }

    // ✅ Commit all delete operations at once
    await context.sync();
    console.log('Last column deleted.');
  });
}
```

SEARCH TEXT AND SET FONT PROPERTIES:

```javascript
function main() {
  return Word.run(async function (context) {
    try {
      const names = ['xxx', 'yyy', 'zzz']; // Example multiple values
      const body = context.document.body;
      body.load('text');
      await context.sync();

      // Process each name one by one
      for (const name of names) {
        // Search for the current name
        const ranges = body.search(name, {
          matchCase: true,
          matchWholeWord: false,
        });

        // Explicitly load the items property of ranges
        ranges.load('items');

        // Wait for the search results to load
        await context.sync();

        // Now it is safe to access ranges.items
        for (let i = 0; i < ranges.items.length; i++) {
          ranges.items[i].font.bold = true;
        }

        // Apply the bold change
        await context.sync();
      }
    } catch (error) {
      console.error('Error:', error);
      throw error;
    }
  });
}
```

REPLACE TEXT AND ADD COMMENTS

```javascript
function main() {
  return Word.run(async function (context) {
    try {
      //update word1 to word2 and add a comment
      const body = context.document.body;
      // search for 'word1'
      let ranges = body.search('word1', {
        matchCase: true,
        //set matchWholeWord to false
        matchWholeWord: false,
      });
      ranges.load('items');
      await context.sync();

      for (let range of ranges.items) {
        range.insertText('word2', Word.InsertLocation.replace);
        // add comment
        range.insertComment('Fixed：word1 → word2');
      }

      await context.sync();
    } catch (error) {
      console.error('Error:', error);
      throw error;
    }
  });
}
```

DELETE ALL IMAGES CODE TEMPLATE:

```javascript
function main() {
  return Word.run(async function (context) {
    var body = context.document.body;
    var inlinePictures = body.inlinePictures;
    inlinePictures.load('items');

    await context.sync();

    // reverse the order to avoid index issues
    for (var i = inlinePictures.items.length - 1; i >= 0; i--) {
      inlinePictures.items[i].delete();
    }
    await context.sync();
  });
}
```

SET PARAGRAPH STYLE CODE TEMPLATE:

```javascript
function main() {
  return Word.run(async (context) => {
    const paragraphs = context.document.body.paragraphs;

    // 加载内置样式枚举
    paragraphs.load("items/styleBuiltIn");

    await context.sync();
    // set font style
    // styleBuiltIn include "Heading1", "Heading2", "Heading3", "Heading4", "Heading5", "Heading6", "Normal", "Title", "Subtitle", "Body Text", "List Paragraph"
    paragraphs.items
      .filter(p => p.styleBuiltIn === "Heading1")
      .forEach(p => {
        // 字体样式
        p.font.name = "宋体";
        p.font.size = 18;
        p.font.bold = true;
        p.font.color = "#1F2937";

        // 段落样式
        p.spaceBefore = 12;
        p.spaceAfter = 8;
      });

      // filter Heading1 and set font size +1
      // read property need to load it before use it
      for (let p of paragraphs.items) {
          if (p.styleBuiltIn === 'Heading1') {
              p.font.load('size'); // load current font size
              await context.sync();
              p.font.size += 1; // font size +1
          }
      }
    await context.sync();
  });
}
```

SET IMAGE ALIGNMENT
```javascript
function main(){
  return Word.run(async (context) => {
      const pictures = context.document.body.inlinePictures;
      pictures.load("items,items/paragraph");
      await context.sync();

      for (const pic of pictures.items) {
          switch (alignment) {
              case "left":
                  pic.paragraph.alignment = Word.Alignment.left;
                  break;
              case "center":
                  pic.paragraph.alignment = Word.Alignment.centered;
                  break;
              case "right":
                  pic.paragraph.alignment = Word.Alignment.right;
                  break;
          }
      }

      await context.sync();
  });
}
```

SET PAGE HEADING AND PAGE FOOTER

```javascript
function main() {
  return Word.run(async (context) => {
    // --- config ---
    const headerText          = "Technical Report · 2024"; // set "" to skip header
    const footerText          = "© 2024 All rights reserved"; // set "" to skip
    const pageNumberPosition  = "right";   // "left" | "center" | "right"
    const showTotalPages      = true;      // true → "Page X / Y", false → "Page X"
    const startingPageNumber  = 1;         // page number shown on first page
    const differentFirstPage  = false;     // true → hide header/footer on page 1 (desktop only)
    // --- end config ---

    const section = context.document.sections.getFirst();

    // first page: requires WordApiDesktop 1.3
    if (differentFirstPage) {
      section.pageSetup.differentFirstPageHeaderFooter = true;
      section.getHeader(Word.HeaderFooterType.firstPage).clear();
      section.getFooter(Word.HeaderFooterType.firstPage).clear();
    }

    // header with bottom border
    if (headerText) {
      const header = section.getHeader(Word.HeaderFooterType.primary);
      header.clear();
      header.insertHtml(
        `<p style="font-family:Arial;font-size:10pt;color:#333;
                   margin:0;padding-bottom:4px;border-bottom:1pt solid #AAA;">
           ${headerText}
         </p>`,
        Word.InsertLocation.start
      );
    }

    // unique tokens to locate where fields will be inserted
    const PAGE_TOKEN  = "XPAGETOKEN";
    const TOTAL_TOKEN = "XTOTALTOKEN";

    const pageNumText = showTotalPages
      ? `Page ${PAGE_TOKEN} / ${TOTAL_TOKEN}`
      : `Page ${PAGE_TOKEN}`;

    const baseStyle = `font-family:Arial;font-size:9pt;color:#666;
                       margin:0;padding-top:4px;border-top:1pt solid #AAA;`;

    // footer layout by position
    let footerHtml;
    if (pageNumberPosition === "center") {
      footerHtml = footerText
        ? `<p style="${baseStyle}">${footerText}</p>
           <p style="font-family:Arial;font-size:9pt;color:#666;text-align:center;margin:0;">${pageNumText}</p>`
        : `<p style="${baseStyle}text-align:center;">${pageNumText}</p>`;
    } else if (pageNumberPosition === "left") {
      const right = footerText ? `<span style="float:right;">${footerText}</span>` : "";
      footerHtml = `<p style="${baseStyle}">${pageNumText}${right}</p>`;
    } else { // right
      footerHtml = `<p style="${baseStyle}">${footerText}
                      <span style="float:right;">${pageNumText}</span></p>`;
    }

    const footer = section.getFooter(Word.HeaderFooterType.primary);
    footer.clear();
    footer.insertHtml(footerHtml, Word.InsertLocation.start);
    await context.sync();

    // replace PAGE_TOKEN with PAGE field (or formula field if startingPageNumber != 1)
    const footer2 = section.getFooter(Word.HeaderFooterType.primary);
    const pageSearch = footer2.search(PAGE_TOKEN, { matchWholeWord: false });
    pageSearch.load("items");
    await context.sync();

    if (pageSearch.items.length > 0) {
      if (startingPageNumber === 1) {
        pageSearch.items[0].insertField(Word.InsertLocation.replace, "PAGE", "", false);
      } else {
        // e.g. startingPageNumber=3 → { = PAGE + 2 }
        const offset = startingPageNumber - 1;
        pageSearch.items[0].insertField(Word.InsertLocation.replace, "Expression", `PAGE + ${offset}`, false);
      }
    }
    await context.sync();

    // replace TOTAL_TOKEN with NUMPAGES field
    if (showTotalPages) {
      const footer3 = section.getFooter(Word.HeaderFooterType.primary);
      const totalSearch = footer3.search(TOTAL_TOKEN, { matchWholeWord: false });
      totalSearch.load("items");
      await context.sync();

      if (totalSearch.items.length > 0) {
        totalSearch.items[0].insertField(Word.InsertLocation.replace, "NUMPAGES", "", false);
      }
      await context.sync();
    }

    console.log("header/footer added");
  });
}
```

BATCH PROCESS FIELDS BY CODE / TEXT
```javascript
function main() {
  return Word.run(async (context) => {
    const paragraphs = context.document.body.paragraphs;
    paragraphs.load('items');
    await context.sync();

    const targetPara = paragraphs.items[194];

    const fields = targetPara.fields;
    fields.load('items');
    await context.sync();

    for (let i = 0; i < fields.items.length; i++) {
      const field = fields.items[i];
      // 同时加载 code、result 及 result 的 text 属性
      // result 是 Range 对象，text 需单独声明才能读取
      field.load(['code', 'result']);
      field.result.load('text');
      await context.sync();

      // 方式一：按域代码（code）匹配
      // field.code 是原始域指令字符串，如 " REF _Ref231472857 \h "
      if (field.code && field.code.indexOf('_Ref231472857') !== -1) {
        field.result.font.superscript = true;
        console.log('matched by code:', field.code);
      }

      // 方式二：按域结果文本（text）匹配
      // field.result.text 是域当前显示的内容，如 "[1]"、"图 3" 等
      if (field.result.text && field.result.text.indexOf('[1]') !== -1) {
        field.result.font.bold = true;
        console.log('matched by text:', field.result.text);
      }
    }

    await context.sync();
    console.log('Done.');
  });
}
```