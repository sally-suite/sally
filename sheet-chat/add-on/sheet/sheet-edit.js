function getValues(limit, sheetName, options = { range: 'default', includeFormulas: false }) {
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

  var values = range.getValues();
  if (options.includeFormulas) {
    var formulas = range.getFormulas();
    for (var i = 0; i < formulas.length; i++) {
      for (var j = 0; j < formulas[i].length; j++) {
        if (formulas[i][j] && formulas[i][j].startsWith('=')) {
          values[i][j] = 'eq:' + formulas[i][j];
        }
      }
    }
  }

  if (!limit) {
    return JSON.stringify(values);
  }

  return JSON.stringify(values.slice(0, limit));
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
    var processedValues = values.map(function (row) {
      return row.map(function (cell) {
        if (typeof cell === 'string' && cell.startsWith('eq:=')) {
          return cell.substring(3);
        }
        return cell;
      });
    });
    dataRange.setValues(processedValues);
    // dataRange.activate();
  }
  return dataRange;
}

function getSheetInfo() {
  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  var fileName = spreadsheet.getName();
  var sheets = spreadsheet.getSheets();
  var activeSheet = spreadsheet.getActiveSheet();
  var current = activeSheet.getName();
  var names = sheets.map((p) => p.getName());
  var sheetInfo = [];

  var activeRangeSelection = activeSheet.getActiveRange();
  var activeRangeAddress = activeRangeSelection ? current + '!' + activeRangeSelection.getA1Notation() : '';

  sheets.forEach(function (sheet) {
    var sheetName = sheet.getName();
    var range;

    // If it's active sheet and selection is multiple cells, use selection
    if (
      sheetName === current &&
      activeRangeSelection &&
      (activeRangeSelection.getNumRows() > 1 || activeRangeSelection.getNumColumns() > 1)
    ) {
      range = activeRangeSelection;
    } else {
      range = sheet.getDataRange();
    }

    var rowCount = range.getNumRows();
    var columnCount = range.getNumColumns();

    if (
      rowCount === 0 ||
      columnCount === 0 ||
      (rowCount === 1 && columnCount === 1 && range.getValue() === '')
    ) {
      // Empty sheet or single empty cell
      return;
    }

    // Limit to top 10 rows
    var limitRows = 10;
    var numRows = Math.min(rowCount, limitRows);
    var numCols = columnCount;

    var rowStart = range.getRow();
    var colStart = range.getColumn();

    var subRange = sheet.getRange(rowStart, colStart, numRows, numCols);
    var displayValues = subRange.getDisplayValues();

    // Add coordinates
    var colCoords = [];
    for (var j = 0; j < numCols; j++) {
      colCoords.push(_columnNum2letter(colStart + j - 1));
    }

    var valuesWithCoords = [['#', ...colCoords]];

    for (var i = 0; i < displayValues.length; i++) {
      valuesWithCoords.push([(rowStart + i).toString(), ...displayValues[i]]);
    }

    var markdown = _arrayToMarkdownTable(valuesWithCoords);

    sheetInfo.push({
      sheetName: sheetName,
      first10Rows: markdown,
      address: range.getA1Notation(),
      rowCount: rowCount,
      columnCount: columnCount,
      description:
        'Data range is ' +
        range.getA1Notation() +
        ', first10Rows is the first 10 rows of data in the data range. The first row of values is column letters, the first item of each row is row number',
    });
  });

  return JSON.stringify({
    fileName: fileName,
    current: current,
    sheets: names,
    sheetInfo: sheetInfo,
    activeRange: activeRangeAddress,
  });
}

function _arrayToMarkdownTable(array) {
  if (!array || array.length === 0) return '';
  var headers = array[0];
  var body = array.slice(1);
  var markdown = '| ' + headers.join(' | ') + ' |\n';
  markdown += '| ' + headers.map(function () { return '---'; }).join(' | ') + ' |\n';
  body.forEach(function (row) {
    markdown +=
      '| ' +
      row
        .map(function (cell) {
          return cell === null || cell === undefined ? '' : cell.toString().replace(/\|/g, '\\|');
        })
        .join(' | ') +
      ' |\n';
  });
  return markdown;
}

function getValuesByRange(row, column, numRows, numColumns, sheetName, includeFormulas) {
  const activeSpreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  let sheet;
  if (sheetName) {
    sheet = activeSpreadsheet.getSheetByName(sheetName);
  }
  if (!sheet) {
    sheet = activeSpreadsheet.getActiveSheet();
  }
  var range;
  if (typeof row === 'string') {
    const a1notion = row;
    range = sheet.getRange(a1notion);
  } else {
    range = sheet.getRange(row, column, numRows, numColumns);
  }
  var values = range.getValues();
  if (includeFormulas) {
    var formulas = range.getFormulas();
    for (var i = 0; i < formulas.length; i++) {
      for (var j = 0; j < formulas[i].length; j++) {
        if (formulas[i][j] && formulas[i][j].startsWith('=')) {
          values[i][j] = 'eq:' + formulas[i][j];
        }
      }
    }
  }
  return JSON.stringify(values);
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

  if (!values || values.length === 0 || !values[0] || values[0].length === 0) return;

  var processedValues = values.map(function (row) {
    return row.map(function (cell) {
      if (typeof cell === 'string' && cell.startsWith('eq:=')) {
        return cell.substring(3);
      }
      return cell;
    });
  });

  const dataRows = processedValues.length;
  const dataCols = processedValues[0].length;

  let range;
  if (typeof row === 'string') {
    const a1Range = sheet.getRange(row);
    const startRow = a1Range.getRow();
    const startCol = a1Range.getColumn();
    // Use the dimensions of the data, starting from the top-left of the specified range
    range = sheet.getRange(startRow, startCol, dataRows, dataCols);
  } else {
    // If numeric row/col are provided
    const actualRows = numRows > 0 ? Math.min(numRows, dataRows) : dataRows;
    const actualCols = numColumns > 0 ? Math.min(numColumns, dataCols) : dataCols;
    range = sheet.getRange(row, column, actualRows, actualCols);
    if (actualRows < dataRows || actualCols < dataCols) {
      processedValues = processedValues.slice(0, actualRows).map(function (r) {
        return r.slice(0, actualCols);
      });
    }
  }

  range.setValues(processedValues);
}

function getActiveRange(includeFormulas) {
  const range = SpreadsheetApp.getActiveSpreadsheet()
    .getActiveSheet()
    .getActiveRange();
  var values = range.getValues();
  if (includeFormulas) {
    var formulas = range.getFormulas();
    for (var i = 0; i < formulas.length; i++) {
      for (var j = 0; j < formulas[i].length; j++) {
        if (formulas[i][j] && formulas[i][j].startsWith('=')) {
          values[i][j] = 'eq:' + formulas[i][j];
        }
      }
    }
  }
  return {
    address: range.getA1Notation(),
    row: range.getRow(),
    col: range.getColumn(),
    rowNum: range.getNumRows(),
    colNum: range.getNumColumns(),
    values: values,
  };
}

function testSheetInfo() {
  const result = getSheetInfo();
  Logger.log(JSON.stringify(result));
}
