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
  let startRow = 1; // 起始行号
  let startColumn = 1; // 起始列号

  if (selection.getNumRows() > 1 || selection.getNumColumns() > 1) {
    startRow = selection.getRow();
    startColumn = selection.getColumn();
  }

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
  const activeSpreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const current = activeSpreadsheet.getActiveSheet().getName();
  const sheets = activeSpreadsheet.getSheets().map((p) => p.getName());

  return {
    current,
    sheets,
  };
}

function getSheetInfo() {
  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  var sheets = spreadsheet.getSheets();
  var activeSheet = spreadsheet.getActiveSheet();
  var current = activeSheet.getName();
  var names = sheets.map((p) => p.getName());
  var sheetInfo = [];
  var activeRange = activeSheet.getActiveRange();
  var activeRangeAddress = activeRange.getA1Notation();

  sheets.forEach(function (sheet) {
    var sheetName = sheet.getName();
    var range = _getActiveRange(sheet);
    var headers = range.getValues()[0];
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

    sheetInfo.push({
      sheetName: sheetName,
      headers: headerInfo,
      dataRangeCells: dataRange,
    });
  });

  return {
    current,
    sheets: names,
    sheetInfo,
    activeRange: activeRangeAddress,
  };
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
    const range = sheet.getRange(row, column, numRows, numColumns);
    range.setValues(values);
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
