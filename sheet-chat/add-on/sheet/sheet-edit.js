function getValues(limit, sheetName, options = { range: 'default' }) {
  const activeSpreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  let sheet;
  if (sheetName) {
    sheet = activeSpreadsheet.getSheetByName(sheetName);
  }
  if (!sheet && typeof sheetIndex !== 'undefined') {
    sheet = activeSpreadsheet.getSheets[sheetIndex];
  }
  if (!sheet) {
    sheet = activeSpreadsheet.getActiveSheet();
  }
  let range;
  if (!options || options.range === 'default') {
    range = _getActiveRange(sheet);
  } else if (options.range === 'all') {
    range = sheet.getDataRange();
  }

  if (!limit) {
    return JSON.stringify(range.getValues());
  }
  // const sheet = SpreadsheetApp.getActiveSheet();
  // let range = SpreadsheetApp.setActiveRange();
  const row = range.getRow();
  const col = range.getColumn();
  const rowNum = range.getNumRows();
  const colNum = range.getNumColumns();
  if (rowNum > limit) {
    range = sheet.getRange(row, col, limit, colNum);
  }
  return JSON.stringify(range.getValues());
}

function setValues(values, sheetName) {
  const activeSpreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = activeSpreadsheet.getActiveSheet();
  if (sheetName) {
    sheet = activeSpreadsheet.getSheetByName(sheetName);
  }
  const selection = sheet.getActiveRange();
  const startRow = selection.getRow(); // 起始行号
  const startColumn = selection.getColumn(); // 起始列号

  const numRows = values.length; // 数据行数
  const numColumns = values[0].length; // 数据列数
  const dataRange = sheet.getRange(startRow, startColumn, numRows, numColumns);
  if (numRows > 0 && numColumns > 0) {
    dataRange.clearContent();
    dataRange.setValues(values);
    // dataRange.activate();
  }
  return dataRange;
}

function getSheetInfo() {
  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  var sheets = spreadsheet.getSheets();
  var activeSheet = spreadsheet.getActiveSheet();
  var current = activeSheet.getName();
  var names = sheets.map((p) => p.getName());
  var sheetInfo = [];
  var activeRange = _getActiveRange(activeSheet);
  var address = activeRange.getA1Notation();
  var activeRangeAddress = `${current}!${address}`;
  sheets.forEach(function (sheet) {
    var sheetName = sheet.getName();
    var range = _getActiveRange(sheet);
    var values = range.getValues();
    var headers = values[0];
    var dataRange = range.getA1Notation();
    var row = range.getRow();
    var col = range.getColumn();
    // sheet.getActiveRange().getRow()

    var headerInfo = headers.map(function (header, index) {
      return {
        name: header,
        addr: _columnNum2letter(col + index - 1) + (row + ''),
        row: row,
        column: col + index,
      };
    });
    var dataRowExample = values.slice(1, 3);
    sheetInfo.push({
      sheetName: sheetName,
      headers: headerInfo,
      dataRangeCells: `${sheetName}!${dataRange}`,
      dataRowExample,
    });
  });

  return JSON.stringify({
    current,
    sheets: names,
    sheetInfo,
    activeRange: activeRangeAddress,
  });
}

function getValuesByRange(row, column, numRows, numColumns, sheetName) {
  const activeSpreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  let sheet;
  if (sheetName) {
    sheet = activeSpreadsheet.getSheetByName(sheetName);
  }
  if (!sheet) {
    sheet = activeSpreadsheet.getActiveSheet();
  }
  if (typeof row === 'string') {
    const a1notion = row;
    const values = sheet.getRange(a1notion).getValues();
    return JSON.stringify(values);
  } else {
    const values = sheet.getRange(row, column, numRows, numColumns).getValues();
    return JSON.stringify(values);
  }
}
function setValuesByRange(values, row, column, numRows, numColumns, sheetName) {
  const activeSpreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  let sheet;
  if (sheetName) {
    sheet = activeSpreadsheet.getSheetByName(sheetName);
  }
  if (!sheet) {
    sheet = activeSpreadsheet.getActiveSheet();
  }
  if (typeof row === 'string') {
    const a1notion = row;
    const range = sheet.getRange(a1notion);
    range.setValues(values);
  } else {
    const actualNumRows = Math.min(numRows, values.length);
    const range = sheet.getRange(row, column, actualNumRows, numColumns);
    range.setValues(values.slice(0, actualNumRows));
  }
}

function getActiveRange() {
  const range = SpreadsheetApp.getActiveSpreadsheet()
    .getActiveSheet()
    .getActiveRange();
  return {
    address: range.getA1Notation(),
    row: range.getRow(),
    col: range.getColumn(),
    rowNum: range.getNumRows(),
    colNum: range.getNumColumns(),
    values: range.getValues(),
  };
}

function testSheetInfo() {
  const result = getSheetInfo();
  Logger.log(JSON.stringify(result));
}
