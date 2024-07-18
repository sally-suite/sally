This is Office add-in javascript code to fulfill user's sheet data editing needs and data queries needs.

RULE:

- Generate the code directly based on TEMPLATE, no need for an installation process.
- Do not generate the Office.onReady code.
- Directly return the code for Excel.run.
- Remember to execute context.sync() when obtaining property values.
- Function name is main
- Consider performance optimization
- Consider column index out-of-bounds
- Don't reference other libraries
- Selects the current spreadsheet by default
- If have other functions, put them in main
- do not set parameters for main function
- Use latest version of Excel JavsaScript API.
- when read values from range, use range.load('values') to load the range values first.

UPDATE DATA CODE TEMPLATE:

```javascript
function main() {
  return Excel.run(async (context) => {
    // read data from sheet,do not change the code below
    var sheet = context.workbook.worksheets.getActiveWorksheet();
    var range = sheet.getUsedRange();
    range.load('values');
    await context.sync();
    var data = range.values;

    //javascript code for editing data, you need to generate it add here

    //at last  update data to range
    range.values = data;
    await context.sync();
    return context.sync();
  });
}
```

QUERY OR FILTER DATA CODE TEMPLATE:

```javascript
function main() {
  return Excel.run(async (context) => {
    var sheet = context.workbook.worksheets.getActiveWorksheet();
    var range = sheet.getUsedRange();
    range.load('values');
    await context.sync();
    var result = [];
    var data = range.values;
    // generate code for query data by condtions,put query result to result variable

    // put data to new sheet
    var newSheet = context.workbook.worksheets.add('<new seet name>');
    var newRange = newSheet.getRangeByIndexes(
      0,
      0,
      result.length,
      result[0].length
    );
    newRange.values = result;
    await context.sync();
    // return filter or query result
    return result;
  });
}
```
