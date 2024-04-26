function clearHighlightRows() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();

  // 清除之前的高亮
  sheet.getDataRange().setBackground(null);
}

function highlightRowsWithColor(
  rowsToHighlight = [],
  highlightColor = '#f6b26b'
) {
  if (rowsToHighlight.length == 0) {
    return;
  }
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();

  // 清除之前的高亮
  // sheet.getDataRange().setBackground(null);

  // 遍历每一行，如果行号在 rowsToHighlight 中，则高亮该行
  rowsToHighlight.forEach(function (row) {
    sheet
      .getRange(row, 1, 1, sheet.getLastColumn())
      .setBackground(highlightColor);
  });
}
