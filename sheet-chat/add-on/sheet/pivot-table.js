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
  title = '',
  source_range = '',
  rows = [],
  columns = [],
  values = [],
  filters = [],
  chartConfig = {},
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
  if (title) {
    sheet = spreadsheet.getSheetByName(title);
    if (!sheet) {
      sheet = spreadsheet.insertSheet(title);
    } else {
      let i = 1;
      while (true) {
        sheet = spreadsheet.getSheetByName(title + i);
        if (!sheet) {
          sheet = spreadsheet.insertSheet(title + i);
          break;
        }
        i++;
      }
    }
  }

  if (!sheet) {
    sheet = spreadsheet.insertSheet(
      spreadsheet.getActiveSheet().getIndex() + 1
    );
  }

  sheet.setHiddenGridlines(true);
  var pivotTable = sheet.getRange('A1').createPivotTable(sourceData);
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

  // 创建图表
  const pivotRange = _getActiveRange(sheet);
  const lastRow = pivotRange.getLastRow();
  const lastColumn = pivotRange.getLastColumn();
  const charRange = sheet.getRange(1, 1, lastRow - 1, lastColumn);

  // 处理每个图表配置
  const { chartType = 'Bar', chartTitle = '' } = chartConfig;

  // 创建新图表
  let chart = sheet
    .newChart()
    .setNumHeaders(1)
    .setChartType(chartMap[chartType])
    .setPosition(lastRow + 2, 1, 0, 0)
    .setOption('title', chartTitle)
    .addRange(charRange)
    .build();

  // 构建并插入图表
  sheet.insertChart(chart);

  sheet.activate();

  const blob = chart.getAs('image/jpeg');
  const image = `data:image/jpeg;base64,${blobToBase64(blob)}`;
  const pivotValues = pivotRange.getValues();
  return {
    image,
    title: chartTitle,
    values: pivotValues,
  };
}

function testPivotTable() {
  createPivotTable({
    source_range: 'shee1!A1:D7',
    title: '测试',
    columns: [],
    rows: [1],
    values: [
      {
        column: 2,
        title: '对对对',
        summarize_by: 'SUM',
        show_as: 'DEFAULT',
      },
    ],
    chartConfig: {
      chartType: 'Line',
      chartTitle: '测试',
    },
  });
}
