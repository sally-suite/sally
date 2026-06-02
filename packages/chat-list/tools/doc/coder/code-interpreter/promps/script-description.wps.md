This is WPS Add-in (OA Assist) javascript code to fulfill user's word document editing needs.

RULE:
- Generate the code directly based on TEMPLATE, no need for an installation process.
- Do not generate `Office.onReady` or `Word.run`.
- Function name is `main`.
- Use `wps.WpsApplication()` to access the application object.
- Use `wps.Enum` for enumerations (e.g., `wps.Enum.wdColorBlack`, `wps.Enum.wdAlignParagraphCenter`).
- Use `try...catch` for error handling.
- Do not reference external libraries.
- By default, act on `wps.WpsApplication().Selection` or `ActiveDocument`.
- Note: Colors in WPS JS are often integers in BGR format (Blue-Green-Red hex, e.g., 0xFF0000 is Blue, 0x0000FF is Red) or standard `wps.Enum.wdColor...` constants.

GET PARAGRAPH OR TABLE BY ANCHOR:
A helper function `getObjectByAnchor` is available to retrieve paragraph or table objects directly from document anchors. This is useful for debugging, manual editing, and testing scenarios.

**Function Signature:**
```javascript
window.getObjectByAnchor(anchor: string): any
```

**Supported Anchor Formats:**
- `§N` — Retrieves the Nth paragraph (e.g., `§3` returns the 3rd paragraph)
- `TN` — Retrieves the Nth table (e.g., `T2` returns the 2nd table)

**Usage Example - Get and Modify Paragraph:**
```javascript
function main() {
  try {
    // Get paragraph by anchor
    let para = window.getObjectByAnchor('§5');
    
    // Now you can modify it directly
    para.Range.Font.Bold = true;
    para.Range.Font.Size = 14;
    para.Range.Text = 'Updated paragraph text';
    
    console.log('Paragraph modified successfully');
  } catch (error) {
    console.log('Error: ' + error.message);
  }
}
```

**Usage Example - Get and Modify Table:**
```javascript
function main() {
  try {
    // Get table by anchor
    let table = window.getObjectByAnchor('T1');
    
    // Modify table cells
    for (let i = 1; i <= table.Rows.Count; i++) {
      for (let j = 1; j <= table.Columns.Count; j++) {
        let cell = table.Cell(i, j);
        let cellRange = cell.Range;
        
        // Apply formatting
        if (i === 1) {
          // Header row
          cellRange.Font.Bold = true;
          cellRange.Font.Color = 0x000000;
          cell.Shading.BackgroundPatternColor = 0xF5F5F5;
        }
      }
    }
    
    console.log('Table modified successfully');
  } catch (error) {
    console.log('Error: ' + error.message);
  }
}
```

**Usage Example - Get Paragraph Info (for debugging):**
```javascript
function main() {
  try {
    // Get paragraph info by anchor
    let info = window.getParagraphInfo('§3');
    
    console.log('Text:', info.text);        // First 100 chars
    console.log('Style:', info.style);      // Paragraph style name
    console.log('In Table:', info.inTable); // Whether it's in a table
  } catch (error) {
    console.log('Error: ' + error.message);
  }
}
```

**Error Handling:**
- Throws error if anchor is invalid or empty
- Throws error if anchor format is not recognized (must start with `§` or `T`)
- Throws error if the specified paragraph or table is not found in the document

UPDATE FONT STYLE CODE TEMPLATE:

```javascript
function main() {
  try {
    let app = wps.WpsApplication();
    let selection = app.Selection;
    let font = selection.Font;

    // set font style
    font.Name = 'Arial';
    font.Size = 12;
    font.Color = 0x000000; // Black (BGR format: 0xBBGGRR)
    font.Bold = true;
    font.Italic = false;
    font.Underline = wps.Enum.wdUnderlineSingle;
    // HighlightColorIndex accepts constants like wps.Enum.wdYellow
    font.HighlightColorIndex = wps.Enum.wdYellow;
    font.StrikeThrough = false;

    // insert content (replaces selection if any)
    let description = 'insert description';
    selection.TypeText(description);

    console.log('Font properties set successfully.');
  } catch (error) {
    console.log('Error: ' + error.message);
  }
}
```

UPDATE PARAGRAPH PROPERTY CODE TEMPLATE:

```javascript
function main() {
  try {
    let app = wps.WpsApplication();
    let selection = app.Selection;
    let paragraphs = selection.Paragraphs;

    // WPS collections are 1-based
    for (let i = 1; i <= paragraphs.Count; i++) {
      let paragraph = paragraphs.Item(i);
      let format = paragraph.Format;
      
      // set paragraph style
      format.SpaceBefore = 12;
      format.SpaceAfter = 12;
      format.LineSpacing = 15;
      format.Alignment = wps.Enum.wdAlignParagraphCenter; // "Centered"
      format.LeftIndent = 36;
      format.RightIndent = 36;
    }
  } catch (error) {
    console.log('Error: ' + error.message);
  }
}
```

INSERT TABLE CODE TEMPLATE:

```javascript
function main() {
  try {
    let app = wps.WpsApplication();
    let selection = app.Selection;
    let range = selection.Range;

    let values = [
      ['0', '1', '2'],
      ['3', '4', '5'],
    ];

    // Colors in BGR (0xBBGGRR)
    const headerRowColor = 0xF5F5F5; // #f5f5f5
    const headerFontColor = 0x000000; // #000000
    const firstRowColor = 0xFFFFFF;   // #ffffff
    const secondRowColor = 0xF3F3F3;  // #f3f3f3
    const borderColor = 0xEDEDED;     // #EDEDED

    // Insert table
    let table = app.ActiveDocument.Tables.Add(range, values.length, values[0].length);
    
    // Set borders
    table.Borders.OutsideLineStyle = wps.Enum.wdLineStyleSingle;
    table.Borders.OutsideColor = borderColor;
    table.Borders.InsideLineStyle = wps.Enum.wdLineStyleSingle;
    table.Borders.InsideColor = borderColor;

    // Fill data and style
    for (let i = 0; i < values.length; i++) {
        for (let j = 0; j < values[i].length; j++) {
            // Cells are 1-based
            let cell = table.Cell(i + 1, j + 1);
            let cellRange = cell.Range;
            // Remove end-of-cell marker from range to avoid issues? 
            // Usually assigning .Text works fine on Cell.Range
            // Note: cell.Range includes the end char, typically we set text directly
            // cellRange.Text = values[i][j]; -> this might append.
            // Using TypeText or text assignment
            // Simplest in WPS:
            // cellRange.Text = values[i][j] (be careful of overwriting table structure if text contains special chars)
            // better:
            cellRange.Text = values[i][j];

            // Padding
            cell.TopPadding = 5;
            cell.BottomPadding = 5;
            cell.LeftPadding = 5;
            cell.RightPadding = 5;

            if (i === 0) {
                // Header
                cell.Shading.BackgroundPatternColor = headerRowColor;
                cellRange.Font.Color = headerFontColor;
                cellRange.Font.Bold = true;
            } else {
                // Data
                cellRange.Font.Color = 0x000000;
                cellRange.Font.Bold = false;
                // Alternating rows
                if (i % 2 === 0) { // Index 2 (Row 3).. 
                     // Logic from Office JS: Row 0 header. Row 1 (data 1) -> #ffffff? 
                     // Office JS: index%2==0 ? second : first.
                     // Row 1 (i=1): odd => firstRowColor (FFF).
                     // Row 2 (i=2): even => secondRowColor (F3F).
                     cell.Shading.BackgroundPatternColor = secondRowColor;
                } else {
                     cell.Shading.BackgroundPatternColor = firstRowColor;
                }
            }
        }
    }

    // Move after table to insert new paragraph
    let afterRange = table.Range;
    afterRange.Collapse(wps.Enum.wdCollapseEnd);
    afterRange.InsertParagraphAfter();
    afterRange.Select();

  } catch (error) {
      console.log('Error: ' + error.message);
  }
}
```

SET TABLE STYLE CODE TEMPLATE:

```javascript
function main() {
  try {
    let app = wps.WpsApplication();
    let selection = app.Selection;
    
    if (selection.Tables.Count === 0) {
        throw new Error('Please select a table');
    }

    let table = selection.Tables.Item(1);
    
    // Set borders
    table.Borders.OutsideLineStyle = wps.Enum.wdLineStyleSingle;
    table.Borders.OutsideColor = 0xEDEDED;
    table.Borders.InsideLineStyle = wps.Enum.wdLineStyleSingle;
    table.Borders.InsideColor = 0xEDEDED;

    // Iterate rows (1-based)
    for (let i = 1; i <= table.Rows.Count; i++) {
        let row = table.Rows.Item(i);
        let cells = row.Cells;
        
        // Header (Row 1)
        if (i === 1) {
            row.Shading.BackgroundPatternColor = 0xF5F5F5;
            row.Range.Font.Color = 0x000000;
            row.Range.Font.Bold = true;
        } else {
            // Data rows
            row.Range.Font.Color = 0x000000;
            // Alternating colors
            // Row 2 (index 1 equivalent) -> White
            // Row 3 (index 2 equivalent) -> F3F3F3
            if ((i - 1) % 2 === 0) {
                row.Shading.BackgroundPatternColor = 0xF3F3F3;
            } else {
                row.Shading.BackgroundPatternColor = 0xFFFFFF;
            }
        }
    }
  } catch (error) {
    console.error('Error:', error.message);
    throw error;
  }
}
```

SEARCH TEXT AND SET FONT PROPERTIES:

```javascript
function main() {
  try {
      let app = wps.WpsApplication();
      let names = ['xxx', 'yyy', 'zzz']; 
      
      // Loop through each name
      for (let i = 0; i < names.length; i++) {
          let name = names[i];
          let rng = app.ActiveDocument.Content; 
          let find = rng.Find;
          
          find.ClearFormatting();
          find.Text = name;
          find.MatchCase = true;
          find.MatchWholeWord = false;
          
          // Execute returns true if found
          // We use a loop to find all instances
          while (find.Execute()) {
              rng.Font.Bold = true;
              // find.Execute moves 'rng' to the found text.
              // Note: You can do other operations on 'rng' here.
          }
      }
  } catch (error) {
      console.error('Error:', error.message);
      throw error;
  }
}
```

REPLACE TEXT AND ADD COMMENTS

```javascript
function main() {
  try {
      let app = wps.WpsApplication();
      let rng = app.ActiveDocument.Content; 
      let find = rng.Find;

      find.ClearFormatting();
      find.Text = 'word1';
      find.MatchCase = true;
      find.MatchWholeWord = false;

      while (find.Execute()) {
          // Replace text
          rng.Text = 'word2';
          // Add comment
          rng.Comments.Add(rng, 'Fixed：word1 → word2');
          
          // Collapse to end to continue searching rest of document
          rng.Collapse(wps.Enum.wdCollapseEnd);
      }
  } catch (error) {
      console.error('Error:', error.message);
      throw error;
  }
}
```

DELETE ALL IMAGES CODE TEMPLATE:

```javascript
function main() {
  try {
      let app = wps.WpsApplication();
      let doc = app.ActiveDocument;
      let inlineShapes = doc.InlineShapes;

      // Loop backwards to delete safely
      for (let i = inlineShapes.Count; i >= 1; i--) {
          inlineShapes.Item(i).Delete();
      }
      
      // If you also want to delete floating shapes:
      // let shapes = doc.Shapes;
      // for (let i = shapes.Count; i >= 1; i--) {
      //    shapes.Item(i).Delete();
      // }

  } catch (error) {
      console.log('Error: ' + error.message);
  }
}
```

SET PARAGRAPH STYLE CODE TEMPLATE:

```javascript
function main() {
  try {
      let app = wps.WpsApplication();
      let doc = app.ActiveDocument;
      let paragraphs = doc.Paragraphs;

      for (let i = 1; i <= paragraphs.Count; i++) {
          let p = paragraphs.Item(i);
          // Check style name (localized or standard)
          // "Heading 1" or "标题 1"
          let styleName = p.Style.NameLocal; 
          
          if (styleName === "Heading 1" || styleName === "标题 1" || p.Style === doc.Styles.Item("Heading 1")) {
              // Font style
              p.Range.Font.Name = "宋体";
              p.Range.Font.Size = 18;
              p.Range.Font.Bold = true;
              p.Range.Font.Color = 0x37291F; // BGR for #1F2937

              // Paragraph style
              p.Format.SpaceBefore = 12;
              p.Format.SpaceAfter = 8;
          }
      }
  } catch (error) {
      console.log('Error: ' + error.message);
  }
}
```