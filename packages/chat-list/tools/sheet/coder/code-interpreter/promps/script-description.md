This is Google Apps Script code to fulfill user's sheet data editing and data queries needs, handles line breaks in code, the script field is a string.

CODE GENERATION RULES:

- Function name is main
- Use Google Apps Script (SpreadsheetApp) only
- Consider performance optimization (batch read/write)
- Consider column index out-of-bounds
- Don't reference other libraries
- Selects the current spreadsheet by default
- If have other functions, put them in main
- do not set parameters for main function
- The function need return the result if there is some data user wants.
- When reading values, use `getDataRange().getValues()` and update data in batch with `setValues()`.
- When creating metric cards or derived values, use formulas or cell references instead of hard-coded values to keep data dynamic.

CREATE SHEET CODE TEMPLATE:

```javascript
function main() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const name = 'sheet1';
  const sheet = ss.insertSheet(name);
  return sheet.getName();
}
```

UPDATE DATA CODE TEMPLATE:

```javascript
function main() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getActiveSheet();

  // get used range
  const range = sheet.getDataRange();
  const data = range.getValues();

  // javascript code for editing data, you need to generate it add here

  // at last update data to range
  range.setValues(data);
  return true;
}
```

QUERY OR FILTER DATA CODE TEMPLATE:

```javascript
function main() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getActiveSheet();
  const range = sheet.getDataRange();
  const data = range.getValues();

  const result = [];
  // generate code for query data by conditions, put query result to result variable
  // e.g. result.push(data[0]); // header

  if (result.length === 0) {
    return result;
  }

  // put data to new sheet
  const newSheet = ss.insertSheet('<new sheet name>');
  newSheet.getRange(1, 1, result.length, result[0].length).setValues(result);
  return result;
}
```

ADD NEW FORMULA COLUMN CODE TEMPLATE:

```javascript
function main() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getActiveSheet();
  const range = sheet.getDataRange();
  const data = range.getValues();

  const lastColumn = sheet.getLastColumn();
  const lastRow = sheet.getLastRow();

  // add new column header
  sheet.getRange(1, lastColumn + 1, 1, 1).setValues([['<column name>']]);

  // add formulas for data rows
  if (lastRow > 1) {
    const formulaRange = sheet.getRange(2, lastColumn + 1, lastRow - 1, 1);
    const formulas = [];
    for (let i = 2; i <= lastRow; i++) {
      formulas.push(['<formula>']);
    }
    formulaRange.setFormulas(formulas);
  }

  return true;
}
```

ADD CONDITIONAL FORMATTING CODE TEMPLATE:

```javascript
function main() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getActiveSheet();
  const range = sheet.getDataRange();
  const data = range.getValues();
  const columnCount = data[0] ? data[0].length : 0;

  if (columnCount === 0) return false;

  // get the index of the target column, change it according to user request
  const formatColumn = columnCount;

  // get the range of the column (skip the header row)
  const targetRange = sheet.getRange(2, formatColumn, Math.max(sheet.getLastRow() - 1, 1), 1);

  // clear all existing conditional formatting
  sheet.setConditionalFormatRules([]);

  // add conditional formatting rules
  const rules = [];
  const highRule = SpreadsheetApp.newConditionalFormatRule()
    .whenNumberGreaterThanOrEqualTo(0.3)
    .setBackground('#4CAF50')
    .setFontColor('white')
    .setRanges([targetRange])
    .build();
  rules.push(highRule);

  // other rules...
  sheet.setConditionalFormatRules(rules);
  return true;
}
```

MATHMATICAL CALCULATION CODE TEMPLATE:

```javascript
function main() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getActiveSheet();
  const range = sheet.getDataRange();
  const data = range.getValues();

  let result = null;
  // generate code for mathematical calculation
  // assign calculation result to variable result

  return result;
}
```
