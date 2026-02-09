const chartMap = {
  Timeline: Charts.ChartType.TIMELINE,
  Area: Charts.ChartType.AREA,
  Bar: Charts.ChartType.BAR,
  Bubble: Charts.ChartType.BUBBLE,
  Candlestick: Charts.ChartType.CANDLESTICK,
  Column: Charts.ChartType.COLUMN,
  Combo: Charts.ChartType.COMBO,
  Gauge: Charts.ChartType.GAUGE,
  Geo: Charts.ChartType.GEO,
  Histogram: Charts.ChartType.HISTOGRAM,
  Radar: Charts.ChartType.RADAR,
  Line: Charts.ChartType.LINE,
  Org: Charts.ChartType.ORG,
  Pie: Charts.ChartType.PIE,
  Scatter: Charts.ChartType.SCATTER,
  Sparkline: Charts.ChartType.SPARKLINE,
  SteppedArea: Charts.ChartType.STEPPEDAREA,
  Table: Charts.ChartType.TABLE,
  Treemap: Charts.ChartType.TREEMAP,
  Waterfall: Charts.ChartType.WATERFALL,
};

function AddChart({
  address = '',
  type = 'Line',
  title = '',
  xAxisTitle = 1,
  yAxisTitle = '',
  yAxisTitles = [],
  isStack = true,
  position = [2, 2],
}) {
  const sheet = SpreadsheetApp.getActiveSheet();
  const range = address ? sheet.getRange(address) : _getActiveRange();
  const row = range.getRow();
  const col = range.getColumn();
  const numRows = range.getNumRows();
  const numCols = range.getNumColumns();
  const values = range.getValues()[0];
  const chartPostionCol = col + numCols + 1;
  const chartPostionRow = row;
  const chartPosition = position.length > 0 ? position : [2, 2];
  const yCols = yAxisTitles.map((colNumber) => {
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
  const yRanges = yCols.map((col) => {
    return sheet.getRange(row, col, numRows, 1);
  });

  yRanges.forEach((range) => {
    range.setNumberFormat('General');
  });

  const titles = [xAxisTitle];
  const titleCols = titles.concat(yAxisTitles).map((colNumber) => {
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

  const ranges = titleCols.map((col) => {
    return sheet.getRange(row, col, numRows, 1);
  });

  let chart = sheet.newChart().setChartType(chartMap[type]);

  ranges.forEach((range) => {
    chart = chart.addRange(range);
  });
  let chartTitle = title;
  // if (!title && yAxisTitles.length === 1) {
  //   chartTitle = yAxisTitles[0];
  // }
  chart = chart
    .setMergeStrategy(Charts.ChartMergeStrategy.MERGE_COLUMNS)
    .setTransposeRowsAndColumns(false)
    .setNumHeaders(1)
    .setHiddenDimensionStrategy(Charts.ChartHiddenDimensionStrategy.IGNORE_BOTH)
    .setOption('useFirstColumnAsDomain', true)
    .setOption('isStacked', isStack)
    .setOption('title', chartTitle)
    .setOption('applyAggregateData', 0)
    .setOption('series.0.aggregateFunction', 'sum');

  if (chart.setXAxisTitle) {
    chart = chart.setXAxisTitle(xAxisTitle);
  }
  if (chart.setYAxisTitle) {
    chart = chart.setYAxisTitle(yAxisTitle);
  }

  chart = chart
    .setOption('height', 240)
    .setOption('width', 360)
    .setPosition(chartPostionRow, chartPostionCol, ...chartPosition)
    .build();
  sheet.insertChart(chart);
  const blob = chart.getAs('image/jpeg');
  return `data:image/jpeg;base64,${blobToBase64(blob)}`;
}
function insertImage(imageDataUrl,width,height) {
  const sheet = SpreadsheetApp.getActiveSheet();
  let range = sheet.getActiveRange();
  let col = 1,
    row = 1;
  if (range) {
    col = range.getColumn();
    row = range.getRow();
  }
  const img = sheet.insertImage(imageDataUrl, col, row);
  img.setWidth(width||600)
  img.setHeight(height||400)
}