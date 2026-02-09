function getColumnNumberByTitle(range, cols = []) {
  if (!cols || cols.length <= 0) {
    return [];
  }
  const col = range.getColumn();
  // const values = range.getValues()[0];
  const yCols = cols.map((colNumber) => {
    // const idx = values.findIndex((val) => {
    //   if (!val) {
    //     return null;
    //   }
    //   return (
    //     val.replace(/[\r\n\s]+/g, '').toLowerCase() ==
    //     title.replace(/[\r\n\s]+/g, '').toLowerCase()
    //   );
    // });

    return colNumber - 1 + col;
  });
  return yCols;
}

function createPivotTable({
  pivot_table_name = '',
  source_range = '',
  rows = [],
  columns = [],
  values = [],
  filters = [],
  target_sheet = '',
  target_address = '',
}) {
  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  var sourceData = spreadsheet.getRange(source_range);
  var rowIndexs = getColumnNumberByTitle(sourceData, rows);
  var colIndexs = getColumnNumberByTitle(sourceData, columns);
  var valIndexs = getColumnNumberByTitle(
    sourceData,
    values.map((p) => p.column)
  );
  var filterIndexs = getColumnNumberByTitle(sourceData, filters);
  var sheet;
  if (target_sheet) {
    sheet = spreadsheet.getSheetByName(target_sheet);
    if (!sheet) {
      sheet = spreadsheet.insertSheet(target_sheet);
    }
  }

  if (!sheet) {
    sheet = spreadsheet.insertSheet(
      spreadsheet.getActiveSheet().getIndex() + 1
    );
  }

  sheet.setHiddenGridlines(true);
  var anchorAddress = target_address || 'A1';
  var pivotTable = sheet.getRange(anchorAddress).createPivotTable(sourceData);
  rowIndexs.forEach((num) => {
    pivotTable.addRowGroup(num);
  });
  colIndexs.forEach((num) => {
    pivotTable.addColumnGroup(num);
  });
  valIndexs.forEach((num, i) => {
    const config = values[i];
    const { summarize_by, show_as } = config;
    if (summarize_by) {
      const pivotValue = pivotTable.addPivotValue(
        num,
        SpreadsheetApp.PivotTableSummarizeFunction[summarize_by]
      );
      if (show_as) {
        pivotValue.showAs(SpreadsheetApp.PivotValueDisplayType[show_as]);
      }
    }
  });

  filterIndexs.forEach((num) => {
    var col = sourceData.getColumn();
    var values = sourceData.getValues();
    var colValues = values
      .slice(1)
      .map((row) => {
        return row[num - col];
      })
      .filter((p) => !!p);
    var criteria = SpreadsheetApp.newFilterCriteria()
      .setVisibleValues(colValues)
      .build();
    pivotTable.addFilter(num, criteria);
  });

  const pivotRange = getPivotTableRange(pivotTable, sheet);
  const pivotValues = pivotRange.getValues();
  const sheetName=sheet.getName();
  return {
    pivotTableName: getPivotTableName(pivotTable) || pivot_table_name || '',
    values: pivotValues,
    address: `${sheetName}!${pivotRange.getA1Notation()}`,
  };
}

function getPivotTableName(pivotTable) {
  try {
    const anchor = pivotTable.getAnchorCell();
    return anchor.getA1Notation();
  } catch (e) {
    return '';
  }
}

function getPivotTableByNameOrAnchor(sheet, pivotTableName) {
  const pivotTables = sheet.getPivotTables();
  if (!pivotTables || pivotTables.length === 0) {
    return null;
  }
  if (!pivotTableName) {
    return pivotTables[0];
  }
  for (var i = 0; i < pivotTables.length; i++) {
    const anchor = pivotTables[i].getAnchorCell();
    if (anchor && anchor.getA1Notation() === pivotTableName) {
      return pivotTables[i];
    }
  }
  return null;
}

function getPivotTableRange(pivotTable, fallbackSheet) {
  try {
    const anchor = pivotTable.getAnchorCell();
    if (anchor) {
      return anchor.getDataRegion();
    }
  } catch (e) {
    // ignore and fallback
  }
  return _getActiveRange(fallbackSheet);
}


function createPivotChart({
  pivot_sheet_name = '',
  pivot_table_name = '',
  target_sheet = '',
  target_address = '',
  chart_name = '',
  chart_type = '',
  width,
  height,
} = {}) {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const pivotSheet = pivot_sheet_name
    ? spreadsheet.getSheetByName(pivot_sheet_name)
    : spreadsheet.getActiveSheet();
  if (!pivotSheet) {
    throw new Error('Pivot sheet not found');
  }

  const targetSheetName = target_sheet || pivot_sheet_name;
  let targetSheet = targetSheetName
    ? spreadsheet.getSheetByName(targetSheetName)
    : pivotSheet;
  if (!targetSheet && targetSheetName) {
    targetSheet = spreadsheet.insertSheet(targetSheetName);
  }
  if (!targetSheet) {
    targetSheet = pivotSheet;
  }

  const pivotTable = getPivotTableByNameOrAnchor(pivotSheet, pivot_table_name);
  if (!pivotTable) {
    throw new Error('Pivot table not found');
  }
  const pivotRange = getPivotTableRange(pivotTable, pivotSheet);

  const numRows = pivotRange.getNumRows();
  const numCols = pivotRange.getNumColumns();
  const chartRows = Math.max(numRows - 1, 1);
  const chartRange = pivotRange
    .getSheet()
    .getRange(
    pivotRange.getRow(),
    pivotRange.getColumn(),
    chartRows,
    numCols
    );

  let chartRow = pivotRange.getLastRow() + 2;
  let chartCol = pivotRange.getColumn();
  if (target_address) {
    const targetCell = targetSheet.getRange(target_address);
    chartRow = targetCell.getRow();
    chartCol = targetCell.getColumn();
  }

  const chartTypeValue =
    chart_type && chartMap[chart_type] ? chartMap[chart_type] : null;
  if (chart_type && !chartTypeValue) {
    return null;
  }

  let chart = targetSheet
    .newChart()
    .setNumHeaders(1)
    .setChartType(chartTypeValue || Charts.ChartType.BAR)
    .setPosition(chartRow, chartCol, 0, 0)
    .setOption('title', chart_name || '')
    .setOption('height', height || 240)
    .setOption('width', width || 360)
    .addRange(chartRange)
    .build();

  targetSheet.insertChart(chart);

  const blob = chart.getAs('image/jpeg');
  return {
    image: `data:image/jpeg;base64,${blobToBase64(blob)}`,
    title: chart_name || '',
  };
}

function getPivotTables({ sheetName = '' } = {}) {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = sheetName
    ? spreadsheet.getSheetByName(sheetName)
    : spreadsheet.getActiveSheet();
  if (!sheet) {
    return [];
  }
  const pivotTables = sheet.getPivotTables();
  if (!pivotTables || pivotTables.length === 0) {
    return [];
  }
  const result = [];
  for (var i = 0; i < pivotTables.length; i++) {
    const pivotTable = pivotTables[i];
    const pivotRange = getPivotTableRange(pivotTable, sheet);
    result.push({
      pivotTableName: getPivotTableName(pivotTable),
      values: pivotRange.getValues(),
      address: pivotRange.getA1Notation(),
    });
  }
  return result;
}

function createSlicer({
  pivotTableName = '',
  pivotSheetName = '',
  fieldName = '',
  slicerName = '',
  position = null,
} = {}) {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = pivotSheetName
    ? spreadsheet.getSheetByName(pivotSheetName)
    : spreadsheet.getActiveSheet();
  if (!sheet) {
    throw new Error('Sheet not found');
  }

  const pivotTable = getPivotTableByNameOrAnchor(sheet, pivotTableName);
  if (!pivotTable) {
    throw new Error('Pivot table not found');
  }

  const sourceRange = pivotTable.getSourceDataRange();
  const header = sourceRange.getValues()[0] || [];
  const fieldIndex = header.findIndex((name) => String(name) === fieldName);
  if (fieldIndex < 0) {
    throw new Error('Field not found in pivot source range');
  }

  const anchor = pivotTable.getAnchorCell();
  const anchorRow = anchor.getRow();
  const anchorCol = anchor.getColumn();

  const slicer = sheet.insertSlicer(sourceRange, anchorRow, anchorCol);
  if (slicerName) {
    slicer.setTitle(slicerName);
  }

  slicer.setApplyToPivotTables(true);
  slicer.setColumnFilterCriteria(
    fieldIndex + 1,
    SpreadsheetApp.newFilterCriteria().build()
  );

  if (position) {
    const row = position.top || anchorRow;
    const col = position.left || anchorCol;
    slicer.setPosition(row, col, 0, 0);
    return {
      slicerName: slicerName || '',
      position: { top: row, left: col },
    };
  }
  const pivotRange = getPivotTableRange(pivotTable, sheet);
  const row = pivotRange.getRow();
  const col = pivotRange.getLastColumn() + 2;
  slicer.setPosition(row, col, 0, 0);
  return {
    slicerName: slicerName || '',
    position: { top: row, left: col },
  };
}

function testPivotTable() {
  const result= createPivotTable({
    pivot_table_name : "test",
    source_range: 'sheet1!A1:D11',
    target_sheet: '测试',
    target_address: 'A30',
    columns: [],
    rows: [1],
    values: [
      {
        column: 3,
        title: '对对对',
        summarize_by: 'SUM',
        show_as: 'DEFAULT',
      },
    ],
  });
  console.log(result)
}

function testPivotChart(){
  createPivotChart({
  pivot_sheet_name : '测试',
  pivot_table_name : 'A30',
  target_sheet : '测试2',
  target_address : 'A2',
  chart_name : '饼图',
  chart_type : 'Bar',
  width:400,
  height:300,
  })
}

function testGetgetPivotTables(){
  const result=createSlicer({
    pivotTableName :'F1',
  pivotSheetName : 'sheet1',
  fieldName : 'Sales',
  slicerName : '测试',
  position : {
    top:0,left:0
  },
  })
  console.log(result)
}
