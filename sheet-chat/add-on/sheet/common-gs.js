/**
 * @file Google Workspace script server common APIs
 * @description 这里的函数可能给好几个功能调用，给页面读取或写入表格（然后与jira互动）
 * @author weibin.liang@shopee.com
 * @public
 */

/**
 * 是否在獲取所選行的時候過濾掉隱藏行（慢）
 * @type {boolean}
 */
const SELECTED_LINE_FILTER_HIDDEN_ROW = false;

/**
 * 获取当前选中的行的所有值，返回三维数组，下标分别为Range,row,column，同时返回选中的行
 * @example r[2][3][5] 表示第2个区域的第3行第5列（可以使用Ctrl/Command键同时选中多个区域）
 * @return {rows: string[], values: string[][][]}
 */
function getSelectedLineRowsAndValues() {
  const sheet = _getActiveSheet();
  const rowA1 = _filterA1NotationRows(_getSelectedA1Notations());
  let rowA1Filtered = [];
  if (SELECTED_LINE_FILTER_HIDDEN_ROW) {
    rowA1.forEach((a1) => {
      rowA1Filtered = rowA1Filtered.concat(_removeHiddenRowInA1(a1));
    });
  } else {
    rowA1Filtered = rowA1;
  }
  const rangeList = sheet.getRangeList(rowA1Filtered);
  const res = rangeList.getRanges();
  // rangeList.activate();
  const resValues = res.map(function (r) {
    return r.getValues();
  });
  return {
    rows: rowA1Filtered,
    values: resValues,
  };
}

/**
 * 获取当前选中的行的所有值，返回三维数组，下标分别为Range,row,column
 * @example r[2][3][5] 表示第2个区域的第3行第5列（可以使用Ctrl/Command键同时选中多个区域）
 * @return {string} JSON.stringify<string[][][]>
 */
function getSelectedLineValues() {
  return getSelectedLineRowsAndValues().values;
}

/**
 * 在某一行的下方插入多行数据
 * @param {number} row 行号，指定数据插入该行之下
 * @param {(string|null)[][]} dataArray
 */
function insertDataArrayAfterRow(row, dataArray) {
  const newRowNum = dataArray.length;
  if (!newRowNum) {
    return;
  }
  const newColNum = dataArray[0].length;
  const sheet = _getActiveSheet();
  sheet.insertRowsAfter(row, newRowNum);
  const newRange = sheet.getRange(
    `A${row + 1}:${_columnNum2letter(newColNum - 1)}${row + newRowNum}`
  );
  newRange.activate().setValues(dataArray);
  return newRange;
}

/**
 * 更新（覆盖）某一行数据，并且
 *  【取消】1. 对于 Task 的 Summary 字体加粗，对于 Subtask 的 Summary 字体取消加粗
 *  2. 给 Task key 加链接
 *  3. 参数 data 某个值若为空，则跳过此单元格，避免以空值覆盖
 * @param {number} row 行号，指定数据插入该行之下
 * @param {(string|number|null)[]} data
 * @param {string=} parentKey 若为subtask，此处有所属的上级 task key，否则空值
 */
function replaceTaskDataToRow(row, data, parentKey) {
  const sheet = _getActiveSheet();
  const targetRange = sheet.getRange(row, 1, 1, data.length);
  const oldValues = targetRange.getValues();
  const newValues = oldValues[0];
  if (data && data.length) {
    data.forEach((v, i) => {
      if (!v || v === 'null') {
        return;
      }
      if (v) {
        newValues[i] = v;
      }
    });
    targetRange.activate();
    targetRange.setValues([newValues]);
  }
}

/**
 * 选中一行（用于高亮展示）
 * @param {number} row
 * @param {number|string=} columnNumber
 */
function activateRow(row, columnNumber) {
  const sheet = _getActiveSheet();
  const col =
    typeof columnNumber === 'number'
      ? _columnNum2letter(columnNumber)
      : columnNumber || 'Z';
  const range = sheet.getRange(`A${row}:${col}${row}`);
  range.activate();
}
/**
 * 选中几行（用于高亮展示）
 * @param {number[]} rows
 * @param {number|string=} columnNumber
 */
function activateRows(rows, columnNumber) {
  const sheet = _getActiveSheet();
  const reg = /(\d+):(\d+)/;
  const col =
    typeof columnNumber === 'number'
      ? _columnNum2letter(columnNumber)
      : columnNumber || 'Z';
  const rangeList = sheet.getRangeList(
    _combineRowNumber(rows).map((rowA1) => rowA1.replace(reg, `A$1:${col}$2`))
  );
  rangeList.activate();
}

/**
 * activateRows 的 JSON 版本
 * @param {string} rowsJson
 */
function activateRowsByJson(rowsJson) {
  activateRows(JSON.parse(rowsJson));
}

function showSuccessToast(msg) {
  SpreadsheetApp.getActiveSpreadsheet().toast(msg || 'Import tasks SUCCESS.');
}

/**
 * Active sheet by name
 * @param {string} name
 */
function activeSheet(name) {
  const spreadSheet = SpreadsheetApp.getActiveSpreadsheet();
  const activeSheet = spreadSheet.getActiveSheet();
  if (activeSheet.getName() == name) {
    return {
      exist: true,
      activate: true,
    };
  }
  let sheet = spreadSheet.getSheetByName(name);
  if (!sheet) {
    sheet = spreadSheet.insertSheet(name);
  }
  sheet.activate();
  return {
    exist: true,
    activate: true,
  };
}

/**
 * Set user property by key
 * @param {string} key
 * @param {object} info
 */
function saveUserProperty(key, info) {
  var userProperties = PropertiesService.getUserProperties();
  userProperties.setProperty(key, info);
}
/**
 * Get user property by key
 * @param {string} key
 * @returns
 */
function getUserProperty(key) {
  var userProperties = PropertiesService.getUserProperties();
  const config = userProperties.getProperty(key);
  return config;
}

/**
 * Set user cache by key
 * @param {string} key
 * @param {object} info
 */
function saveUserCache(key, info = '') {
  const cache = CacheService.getUserCache();
  cache.put(key, JSON.stringify(info));
}
/**
 * Get user cache by key
 * @param {string} key
 * @returns
 */
function getUserCache(key) {
  const cache = CacheService.getUserCache();
  const value = cache.get(key);
  if (value) {
    return JSON.parse(value);
  }
  return value;
}

/**
 * Init sheet and it's titles
 * @param {string} name
 * @param {Array} titles
 */
function initSheet(name, titles = [], options = { theme: 'LIGHT_GREY' }) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet();
  let tarSheet = sheet.getSheetByName(name);
  if (!tarSheet) {
    tarSheet = sheet.insertSheet(name);
  } else {
    const activeSheet = sheet.getActiveSheet();
    if (activeSheet.getName() != name) {
      sheet.setActiveSheet(tarSheet);
    }

    // const lastRow = tarSheet.getLastRow();
    // tarSheet.getRange(1, 1, lastRow, 99).clearDataValidations().clear();
  }
  if (titles && titles.length > 0) {
    const lastCol = tarSheet.getLastColumn();
    if (lastCol > titles.length) {
      const oldRange = tarSheet.getRange(1, 1, 1, lastCol);
      oldRange.clear();
    }
    const targetRange = tarSheet.getRange(1, 1, 1, titles.length);
    targetRange.setValues([titles]);
    _formatTable(1, 1, 5, titles.length, options);
  }
}

function clearSheet(name) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet();
  let tarSheet = sheet.getSheetByName(name);
  const lastRow = tarSheet.getLastRow();
  tarSheet.getRange(1, 1, lastRow, 99).clearDataValidations().clear();
}

function removeSheet(name) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet();
  let sheets = sheet.getSheets();
  if (sheets.length > 1) {
    let tarSheet = sheet.getSheetByName(name);
    if (tarSheet) {
      sheet.deleteSheet(tarSheet);
    }
  } else {
    const item = sheets[0];
    item.setName('sheet-1');
    const lastRow = item.getLastRow();
    if (lastRow < 1) {
      return;
    }
    item.getRange(1, 1, lastRow, 99).clearDataValidations().clear();
  }
}

function resetSheet(excepts = []) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet();
  let sheets = sheet.getSheets();
  let left = sheets.length;
  sheets.forEach((item, i) => {
    if (excepts.includes(item.getName())) {
      return;
    }
    if (left > 1) {
      sheet.deleteSheet(item);
      left--;
    } else {
      item.setName('sheet-1');
      const lastRow = item.getLastRow();
      if (lastRow < 1) {
        return;
      }
      item.getRange(1, 1, lastRow, 99).clearDataValidations().clear();
    }
  });
}

function setCellFormat(cell, colConfig) {
  const { type, options } = colConfig;
  if (type === 'string') {
    cell.setNumberFormat('@');
  } else if (type === 'boolean') {
    let rule = SpreadsheetApp.newDataValidation()
      .requireCheckbox('yes', 'no')
      .build();
    cell.setDataValidation(rule);
  }
  if (options.length > 0) {
    let rule = SpreadsheetApp.newDataValidation()
      .requireValueInList(options, true)
      .build();
    cell.setDataValidation(rule);
  }
}

/**
 * Add drop down list data to sheet
 * @param {number} row
 * @param {Array} colConfigs
 * @param {Array} urls
 */
function initDataValidationAfterRow(row = 1, colConfigs = [], urls = []) {
  const sheet = _getActiveSheet();
  const lastRow = sheet.getLastRow();
  const rownNum = lastRow - row <= 0 ? 5 : lastRow - row;
  colConfigs.forEach(({ col, type, options }) => {
    let cell = sheet.getRange(row + 1, col + 1, rownNum, 1);
    setCellFormat(cell, { type, options });
  });
  urls.forEach(([col, url]) => {
    addIDLink(col, url);
  });
}

/**
 * Init drop down list data by range
 * @param {string} rangeA1Notation
 * @param {Array} colConfigs
 * @param {Array} urls
 */
function initDataValidationByRange(range, colConfigs = [], urls = []) {
  const sheet = _getActiveSheet();
  // const range = sheet.getRange(rangeA1Notation);
  const row = range.getRow();
  const lastRow = range.getLastRow();
  colConfigs.forEach(([col, colConfig]) => {
    // const { type, options } = colConfig;
    let cell = sheet.getRange(row, col + 1, lastRow - row + 1, 1);
    setCellFormat(cell, colConfig);
  });

  urls.forEach(([col, url]) => {
    addIDLink(col, url);
  });
}

/**
 * Insert rows after row, and add drop down list data
 * @param {number} row
 * @param {Array} dataArray
 * @param {Array} colConfigs drop down list data
 * @param {Array} urls id link
 * @returns
 */
function insertRows(row, dataArray, colConfigs = [], urls = []) {
  const newRowNum = dataArray.length;
  if (!newRowNum) {
    return;
  }
  const sheet = _getActiveSheet();
  const lastRow = sheet.getLastRow();
  sheet
    .getRange(row + 1, 1, lastRow, 99)
    .clearDataValidations()
    .clear();

  const newColNum = dataArray[0].length;
  sheet.insertRowsAfter(row, newRowNum);
  const newRange = sheet.getRange(row + 1, 1, newRowNum, newColNum);
  newRange.setValues(dataArray);

  initDataValidationByRange(newRange, colConfigs, urls);
  return newRange.getA1Notation();
}

function overrideRows(row, dataArray, colConfigs = [], urls = []) {
  const newRowNum = dataArray.length;
  if (!newRowNum) {
    return;
  }
  const newColNum = dataArray[0].length;
  const sheet = _getActiveSheet();
  const lastRow = sheet.getLastRow();
  // delete overflow rows
  if (lastRow > newRowNum + 1) {
    sheet
      .getRange(newRowNum + 2, 1, lastRow - newRowNum - 1, 99)
      .setBackground(null)
      .clearDataValidations()
      .clear();
  }
  // delete overflow columns
  sheet
    .getRange(1, newColNum + 1, lastRow, 99)
    .clearDataValidations()
    .clear();

  const newRange = sheet.getRange(row + 1, 1, newRowNum, newColNum);
  newRange.setBackground(null).setValues(dataArray);

  initDataValidationByRange(newRange, colConfigs, urls);
  return newRange.getA1Notation();
}

/**
 * Insert new rows, diff with old rows
 * @param {string} row
 * @param {Array} dataArray
 * @param {Array} colConfigs
 * @param {Array} urls
 * @returns
 */
function insertNewRows(
  row,
  dataArray,
  colConfigs = [],
  urls = [],
  override = false
) {
  const rowNum = dataArray.length;
  if (!rowNum) {
    return;
  }
  const sheet = _getActiveSheet();
  const lastRow = sheet.getLastRow();
  const ranges = [];
  if (override || lastRow <= 1) {
    const rangeA1Notion = insertRows(row, dataArray, colConfigs, urls);
    ranges.push(rangeA1Notion);
    if (ranges.length > 0) {
      const rangeList = sheet.getRangeList(ranges);
      rangeList.activate();
    }
    return {
      add: rowNum,
    };
  }

  const { addArray, updateArray, deletedArray } = diffRows(dataArray);
  overrideRows(row, dataArray, colConfigs, urls);
  setBgColor(addArray, '#d9ead3');
  setBgColor(updateArray, '#fff2cc');

  return {
    add: addArray.length,
    update: updateArray.length,
    deleted: deletedArray.length,
  };
}

function setBgColor(modifyRows, color) {
  if (modifyRows.length <= 0) return;
  const sheet = _getActiveSheet();
  const newColNum = modifyRows[0].data.length;
  let pre = modifyRows[0].index;
  let rangeIndex = 0;
  let rangeArray = [[pre, pre]];
  for (let i = 1; i < modifyRows.length; i++) {
    const { index } = modifyRows[i];
    if (index == pre + 1) {
      rangeArray[rangeIndex][1] = index;
      pre = index;
    } else {
      rangeIndex++;
      rangeArray[rangeIndex] = [index, index];
      pre = index;
    }
  }
  const notationList = rangeArray.map((item) => {
    const [start, end] = item;
    return sheet
      .getRange(start + 2, 1, end - start + 1, newColNum)
      .getA1Notation();
  });
  const rangeList = sheet.getRangeList(notationList);
  rangeList.setBackground(color);
}

function resetBgColor() {
  const sheet = _getActiveSheet();
  try {
    const lastRow = sheet.getLastRow();
    const range = sheet.getRange(2, 1, lastRow - 1, 99);
    range.setBackground(null);
  } catch (err) {}
}

function updateRows(updateArray, colConfigs, urls) {
  const sheet = _getActiveSheet();
  const ranges = [];
  for (let i = 0; i < updateArray.length; i++) {
    const { index, data } = updateArray[i];
    const range = sheet.getRange(index + 2, 2, 1, data.length - 1);
    range.setValues([data.slice(1)]);
    ranges.push(range.getA1Notation());
  }
  return ranges;
}

/**
 * Add link to id column
 * @param {number} columnIndex column index,start from 0
 * @param {string} url url
 */
function addIDLink(columnIndex, url) {
  const activeSheet = _getActiveSheet();
  const lastRow = activeSheet.getLastRow();
  const ranges = activeSheet.getRange(2, columnIndex + 1, lastRow);
  const values = ranges.getValues().map((value) => {
    const rtv = SpreadsheetApp.newRichTextValue()
      .setText(value)
      .setLinkUrl(url + value)
      .build();
    return [rtv];
  });
  ranges.setRichTextValues(values);
}

/**
 * Append rows to sheet
 * @param {Array} dataArray data[][]
 * @param {Array} colConfigs
 * @param {Array} urls
 * @returns
 */
function appendRows(dataArray = [], colConfigs = [], urls = []) {
  const newRowNum = dataArray.length;
  if (!newRowNum) {
    return;
  }
  const sheet = _getActiveSheet();
  const lastRow = sheet.getLastRow();
  insertRows(lastRow, dataArray, colConfigs, urls);
}

/**
 * Diff with current rows, and append new rows to sheet
 * @param {Array} dataArray like [[0,1],[2,3]]
 * @returns
 */
function diffRows(dataArray) {
  const newRowNum = dataArray.length;
  if (!newRowNum) {
    return;
  }
  const sheet = _getActiveSheet();
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return dataArray;
  }
  const newColNum = dataArray[0].length;
  const oldArray = sheet.getRange(2, 1, lastRow - 1, newColNum).getValues();
  const diffData = diffArray(oldArray, dataArray);
  return diffData;
}

/**
 * Diff old rows and new rows, return new rows
 * @param {Array} oldArray
 * @param {Array} newArray
 * @returns
 */
function diffArray(oldArray, newArray) {
  const add = [];
  const update = [];
  const deleted = [];
  const oldMap = new Map();
  const newMap = new Map();
  newArray.forEach((data, i) => {
    newMap.set(data[0], { index: i, data });
  });
  oldArray.forEach((data, i) => {
    if (!newMap.has(data[0])) {
      deleted.push({
        index: i,
        data,
      });
    }
    oldMap.set(data[0], { index: i, data });
  });

  newArray.forEach((data, i) => {
    if (!oldMap.has(data[0])) {
      add.push({
        index: i,
        data,
      });
    } else {
      const oldItem = oldMap.get(data[0]);
      const diff = data.slice(1).filter((val, i) => {
        if (!val && !oldItem.data[i + 1]) {
          return false;
        }
        return val != oldItem.data[i + 1];
      });
      if (diff.length > 0) {
        update.push({
          index: i,
          data,
        });
      }
    }
  });
  return {
    addArray: add,
    updateArray: update,
    deletedArray: deleted,
  };
}

/**
 * Update rows by ranges
 * @param {Array} updateRows
 * @param {Array} colConfigs
 * @param {Array} urls
 * @returns
 */
function updateRowsByRanges(updateRows = [], colConfigs = [], urls = []) {
  const sheet = _getActiveSheet();

  for (let i = 0; i < updateRows.length; i++) {
    const { range, values } = updateRows[i];
    const newRowNum = values.length;
    if (!newRowNum) {
      continue;
    }
    const newRange = sheet.getRange(range);
    newRange.clearDataValidations().clear();

    const rangeRow = newRange.getRow();
    const rangeLastRow = newRange.getLastRow();
    const rangeCol = newRange.getColumn();
    const rangeLastCol = newRange.getLastColumn();

    const valCol = values[0].length;
    let tarCol = rangeLastCol;
    if (valCol < rangeLastCol) {
      tarCol = valCol;
    }
    const targetRange = sheet.getRange(
      rangeRow,
      1,
      rangeLastRow - rangeRow + 1,
      tarCol
    );
    targetRange.setValues(values);
    targetRange.activate();
    initDataValidationByRange(newRange, colConfigs, urls);
    return newRange;
  }
}

/**
 * Find row number by cell value
 * @param {string} value  cell value
 * @param {number} colNum column number ,start from 1
 * @returns
 */
function findRowNumByValue(value, colNum) {
  const sheet = _getActiveSheet();
  var data = sheet.getRange(2, colNum, sheet.getLastRow() - 1, 1).getValues();
  var rowNum = -1;

  // 循环遍历数据，找到与Test ID和用户匹配的行
  for (var i = 0; i < data.length; i++) {
    if (data[i][colNum - 1] == value) {
      rowNum = i + 2;
      break;
    }
  }

  return rowNum;
}

/**
 * Update rows by cell value, first get rows by cell value,then update that row
 * @param {number} colNum
 * @param {Array} dataArray
 * @param {Array} colConfigs
 * @param {Array} urls
 */
function updateRowByCellValue(
  colNum,
  dataArray = [],
  colConfigs = [],
  urls = []
) {
  const sheet = _getActiveSheet();
  dataArray.forEach((row) => {
    const rowNum = findRowNumByValue(row[colNum - 1], colNum);
    if (rowNum < 0) {
      return;
    }
    const tarCol = row.length;
    const targetRange = sheet.getRange(rowNum, 1, 1, tarCol);
    targetRange.setValues([row]);
    targetRange.activate();
    // const range = targetRange.getA1Notation();
    initDataValidationByRange(targetRange, colConfigs, urls);
  });
}

function getRowColNum() {
  const range = _getActiveRange();
  if (range) {
    return {
      rowNum: range.getNumRows(),
      colNum: range.getNumColumns(),
    };
  }
  return {
    rowNum: 1,
    colNum: 1,
  };
}

function formatTable(options = {}) {
  var selectedRange = SpreadsheetApp.getActiveRange();
  if (!selectedRange) {
    const sheet = _getActiveSheet();
    const lastRow = sheet.getLastRow();
    const lastCol = sheet.getLastColumn();
    _formatTable(1, 1, lastRow, lastCol, options);
  } else {
    const row = selectedRange.getRow();
    const col = selectedRange.getColumn();
    const rowNum = selectedRange.getNumRows();
    const colNum = selectedRange.getNumColumns();
    _formatTable(row, col, rowNum, colNum, options);
  }
}

function getHeaderList() {
  var range = _getActiveRange();
  return range.getValues()[0];
}

function getEmail() {
  const email = Session.getActiveUser().getEmail();
  return email;
}

function setFormulaInRange(formula) {
  const range = SpreadsheetApp.getActiveRange();

  range.setFormula(formula);
}

function transposeTable() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  var data = sheet.getDataRange().getValues();
  var transposedData = _transposeArray(data);
  sheet.clearContents();
  sheet
    .getRange(1, 1, transposedData.length, transposedData[0].length)
    .setValues(transposedData);
}

function insertToSelectedCells(content) {
  var selectedRange = SpreadsheetApp.getActiveSheet().getActiveRange();
  if (selectedRange) {
    selectedRange.setValue(content);
  }
}
