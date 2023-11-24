function getValues(limit) {
  const sheet = _getActiveSheet();
  let range = _getActiveRange();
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

function setValues(values) {
  const sheet = _getActiveSheet();
  const selection = sheet.getActiveRange();
  if (selection.getNumRows() > 1 || selection.getNumColumns() > 1) {
    selection.setValues(values);
  } else {
    const startRow = 1; // 起始行号
    const startColumn = 1; // 起始列号
    const numRows = values.length; // 数据行数
    const numColumns = values[0].length; // 数据列数
    const dataRange = sheet.getRange(
      startRow,
      startColumn,
      numRows,
      numColumns
    );
    if (numRows > 0 && numColumns > 0) {
      dataRange.clearContent();
      dataRange.setValues(values);
      dataRange.activate();
    }
  }
}
