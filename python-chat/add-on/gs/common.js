/**
 * Judge current doc is document or sheet ,and insert table to cell or cursor
 * @param {string[][]} values
 * @returns
 */
function insertTable(values, options = {}) {
  const sheet = SpreadsheetApp.getActiveSheet();
  if (sheet) {
    setValues(values);
    formatTable(options);
  }
}

function insertText(text) {
  const sheet = SpreadsheetApp.getActiveSheet();
  if (sheet) {
    insertToSelectedCells(text);
  }
}

function base64ToFile(base64Data, mimeType, fileName) {
  // 将Base64数据解码为字节数组
  var bytes = Utilities.base64Decode(base64Data);

  var blob = Utilities.newBlob(bytes, mimeType);
  blob.setName(fileName);

  return blob;
}

function flattenArray(arr) {
  return arr.reduce((acc, cur) => {
    if (Array.isArray(cur)) {
      return acc.concat(flattenArray(cur));
    } else {
      return acc.concat(cur);
    }
  }, []);
}
