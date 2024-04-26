function getColumnNumberByTitle(range, titles = []) {
  if (!titles || titles.length <= 0) {
    return [];
  }
  const col = range.getColumn();
  const values = range.getValues()[0];
  const yCols = titles.map((title) => {
    const idx = values.findIndex((val) => {
      if (!val) {
        return null;
      }
      return (
        val.replace(/[\r\n\s]+/g, '').toLowerCase() ==
        title.replace(/[\r\n\s]+/g, '').toLowerCase()
      );
    });

    return idx + col;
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
}) {
  var spreadsheet = SpreadsheetApp.getActive();
  var sourceData = spreadsheet.getRange(source_range);
  var rowIndexs = getColumnNumberByTitle(sourceData, rows);
  var colIndexs = getColumnNumberByTitle(sourceData, columns);
  var valIndexs = getColumnNumberByTitle(
    sourceData,
    values.map((p) => p.title)
  );
  var filterIndexs = getColumnNumberByTitle(sourceData, filters);
  var sheet;
  if (title) {
    sheet = spreadsheet.getSheetByName(title);
    if (!sheet) {
      sheet = spreadsheet.insertSheet(title);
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
  sheet.activate();
}
