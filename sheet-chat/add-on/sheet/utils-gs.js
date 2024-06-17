/**
 * @file Google Workspace script server UTILS
 * @description 这里的函数都是**不会**向表格写入数据的，只会读表和计算
 * @author weibin.liang@shopee.com
 * @private
 */

/**
 * 缓存一些表格数据，以减少表格的频繁读取
 * @type {{[key: string]: any}}
 * @private
 */
const __cache = {};

/**
 * Cached `SpreadsheetApp.getActiveSheet()`
 * @return {Sheet}
 * @private
 */
function _getActiveSheet() {
  __cache.activeSheet = __cache.activeSheet || SpreadsheetApp.getActiveSheet();
  return __cache.activeSheet;
}

/**
 * isRowHiddenByUser(row) 检查一行是否被隐藏或被折叠
 * @param {number} row
 * @return {boolean}
 * @private
 */
function _isRowHiddenByUser(row) {
  __cache.isRowHidden = __cache.isRowHidden || {};
  if (typeof __cache.isRowHidden[`${row}`] === 'undefined') {
    __cache.isRowHidden[`${row}`] = _getActiveSheet().isRowHiddenByUser(row);
  }
  return __cache.isRowHidden[`${row}`];
}

function _getFirstRow() {
  if (__cache.firstRow) {
    return __cache.firstRow;
  }
  const sheet = _getActiveSheet();
  const firstRow = sheet.getRange('A1:Z1').getValues()[0];
  __cache.firstRow = firstRow;
  return firstRow;
}

/**
 * 把列号码转成字母，如 27 => AA （从0开始计算以方便数组操作）
 * @param {number} n
 * @return {string}
 * @private
 */
function _columnNum2letter(n) {
  let result = '';
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 'A'.charCodeAt(0)) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

/**
 * 把字母转成列号，如 AA => 27 （从0开始计算以方便数组操作）
 * @param {string} l
 * @return {number}
 * @private
 */
function _letter2columnNum(l) {
  let result = 0;
  for (let i = 0; i < l.length; i++) {
    result = result * 26 + (l.charCodeAt(i) - 'A'.charCodeAt(0) + 1);
  }
  return result - 1;
}

/**
 * 获取当前选中的行、列标识符，例如 ["D1", "A2:C5", "E:E", "6:6"]
 * @returns {string[]}
 * @private
 */
function _getSelectedA1Notations() {
  if (__cache.selectedA1Notations) {
    return __cache.selectedA1Notations;
  }
  const sheet = _getActiveSheet();
  const ranges = sheet.getActiveRangeList().getRanges();
  __cache.selectedA1Notations = ranges.map(function (v) {
    return v.getA1Notation();
  });
  return __cache.selectedA1Notations;
}

/**
 * 把多个范围标识扩展到整行。["B2:D5", "A3"] => ["2:5", "3:3"]
 * @param {string[]} notationArray
 * @return {string[]}
 * @private
 */
function _filterA1NotationRows(notationArray) {
  return notationArray.map(function (n) {
    return _filterA1NotationRow(n);
  });
}

const MAX_COLUMN_ALPHABET = 'Z';

/**
 * 把一个范围标识扩展到整行。"B2:D5" => "2:5"
 * @param {string} notation
 * @return {string}
 * @private
 */
function _filterA1NotationRow(notation) {
  let r = notation.replace(/[A-Z]/g, '');
  if (r.indexOf(':') < 0) {
    r = MAX_COLUMN_ALPHABET ? `A${r}:${MAX_COLUMN_ALPHABET}${r}` : `${r}:${r}`;
  } else {
    r = `A${r}`.replace(':', `:${MAX_COLUMN_ALPHABET}`);
  }
  return r;
}

/**
 * 获取 filterA1NotationRows(getSelectedA1Notations()) 并缓存之
 * @returns {string[]}
 * @private
 */
function _getFilteredSelectedA1Notations() {
  __cache.filteredSelectedA1Notations =
    __cache.filteredSelectedA1Notations ||
    _filterA1NotationRows(_getSelectedA1Notations());
  return __cache.filteredSelectedA1Notations;
}

/**
 * 给 _getFilteredSelectedA1Notations() 过滤掉隐藏的行 并缓存之
 * @returns {string[]}
 * @private
 */
function _getNotHiddenFilteredSelectedA1Notations() {
  if (__cache.notHiddenFilteredSelectedA1Notations) {
    return __cache.notHiddenFilteredSelectedA1Notations;
  }
  let a = [];
  _getFilteredSelectedA1Notations().forEach((a1) => {
    a = a.concat(_removeHiddenRowInA1(a1));
  });
  __cache.notHiddenFilteredSelectedA1Notations = a;
  return a;
}

/**
 * 把一个单元格标识拆成行号和列字母
 * @param {string} notation
 * @return {[string, number]}
 * @private
 */
function _splitA1XY(notation) {
  const reg = /^([A-Z]*)([0-9]*)$/;
  if (!notation || !reg.test(notation)) {
    return ['', 0];
  }
  const match = reg.exec(notation);
  return [match[1] || '', parseInt(match[2], 10) || 0];
}

/**
 * 把一个标识内被隐藏或折叠的行去掉。"2:9" => ["2:5", "9:9"]
 * @param {string} a1
 * @return {string[]}
 * @private
 */
function _removeHiddenRowInA1(a1) {
  let [left, right] = a1.split(':');
  if (!right) {
    right = left;
  }
  const [leftCol, leftRow] = _splitA1XY(left);
  const [rightCol, rightRow] = _splitA1XY(right);
  let res = [];
  let curRow = leftRow;
  while (curRow <= rightRow && !_isRowHiddenByUser(curRow)) {
    curRow += 1;
  }
  let nextRow = curRow;
  while (nextRow <= rightRow && _isRowHiddenByUser(nextRow)) {
    nextRow += 1;
  }
  if (curRow !== leftRow) {
    res.push(`${leftCol}${leftRow}:${rightCol}${curRow - 1}`);
  }
  if (nextRow <= rightRow) {
    res = res.concat(
      _removeHiddenRowInA1(`${leftCol}${nextRow}:${rightCol}${rightRow}`)
    );
  }
  return res;
}

/**
 * 组合相邻的行号，[5, 6, 7, 10] => ["5:7", "10:10"]
 * @param {number[]} rows
 * @return {string[]}
 * @private
 */
function _combineRowNumber(rows) {
  const _rows = [...rows].sort();
  const res = [];
  let p1 = 0,
    p2 = 1;
  const len = _rows.length;
  while (p2 < len) {
    if (_rows[p2 - 1] + 1 !== _rows[p2]) {
      res.push(`${_rows[p1]}:${_rows[p2 - 1]}`);
      p1 = p2;
    }
    p2++;
  }
  res.push(`${_rows[p1]}:${_rows[p2 - 1]}`);
  return res;
}

function _formatTable(row, col, rowNum, colNum, options = {}) {
  const {
    headerRowColor = '#80cf9c',
    headerFontColor = '#000000',
    firstRowColor = '#ffffff',
    secondRowColor = '#eaf8f0',
    footerRowColor = '#bbe7cc',
    borderColor = '#EDEDED',
    rowFontColor = '#000000',
    theme = 'LIGHT_GREY',
  } = options;
  var spreadsheet = _getActiveSheet();
  var range = spreadsheet.getRange(row, col, rowNum, colNum);
  var banding = range.getBandings();
  if (banding.length > 0) {
    banding[0].remove();
  }
  range.applyRowBanding(SpreadsheetApp.BandingTheme[theme]);
  var headRange = spreadsheet.getRange(row, col, 1, colNum);
  headRange
    .setHorizontalAlignment('center')
    .setFontWeight('bold')
    .setFontColor(headerFontColor);
}

function _getActiveRange(activeSheet) {
  const sheet = activeSheet || _getActiveSheet();

  const selection = SpreadsheetApp.getActiveRange();
  if (selection.getNumRows() > 1 || selection.getNumColumns() > 1) {
    return selection;
  } else {
    const range = sheet.getDataRange();
    const values = range.getValues();
    if (values.length == 1 && values[0].length === 1 && values[0][0] === '') {
      return range;
    }
    // 检查顶部和左侧的空白单元格，找到数据的起始单元格
    for (var i = 0; i < values.length; i++) {
      for (var j = 0; j < values[i].length; j++) {
        if (values[i][j] !== '') {
          return sheet.getRange(
            i + 1,
            j + 1,
            values.length - i,
            values[i].length - j
          );
        }
      }
    }
  }
}

function getRangeA1Notation(sheetName) {
  const activeSpreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  let sheet;
  if (sheetName) {
    sheet = activeSpreadsheet.getSheetByName(sheetName);
  }
  return _getActiveRange(sheet).getA1Notation();
}

function _convertRangeToMarkdown(range) {
  var data = range.getValues();

  var markdown = '|';

  // 获取表头
  var headerRow = data[0];
  for (var i = 0; i < headerRow.length; i++) {
    markdown += ' ' + headerRow[i] + ' |';
  }

  markdown += '\n|';

  // 添加分隔符
  for (var i = 0; i < headerRow.length; i++) {
    markdown += ' --- |';
  }

  markdown += '\n';

  // 添加数据行
  for (var i = 1; i < data.length; i++) {
    var rowData = data[i];
    for (var j = 0; j < rowData.length; j++) {
      markdown += ' ' + rowData[j] + ' |';
    }
    markdown += '\n';
  }

  return markdown;
}

function _transposeArray(array) {
  var newArray = [];
  for (var i = 0; i < array[0].length; i++) {
    newArray.push([]);
    for (var j = 0; j < array.length; j++) {
      newArray[i].push(array[j][i]);
    }
  }
  return newArray;
}

function _template(template, data) {
  return template.replace(/\{\{(.*?)\}\}/g, (_, key) => data[key.trim()] || '');
}

function _extractJsonDataFromMd(inputText) {
  try {
    const result = JSON.parse(inputText);
    return result;
  } catch (err) {
    // Regular expression to extract JSON data
    const regex = /```.*\n([\s\S]+?)```/;
    const match = regex.exec(inputText);

    if (match && match[1]) {
      const jsonData = match[1];
      try {
        const jsonObject = JSON.parse(jsonData);
        return jsonObject;
      } catch (error) {
        console.error('Error parsing JSON:', error);
      }
    }
  }
  return;
}

function base64ToBlob(base64String, contentType) {
  var bytes = Utilities.base64Decode(base64String);
  var blob = Utilities.newBlob(bytes, contentType);
  return blob;
}

function blobToBase64(blob) {
  var bytes = blob.getBytes();
  var base64String = Utilities.base64Encode(bytes);
  return base64String;
}
