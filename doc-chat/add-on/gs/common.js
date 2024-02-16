/**
 * Judge current doc is document or sheet ,and insert table to cell or cursor
 * @param {string[][]} values
 * @returns
 */
function insertTable(values, options = {}) {
  const doc = DocumentApp.getActiveDocument();
  if (doc) {
    insertTableAtCursor(values, options);
    return;
  }
}

function insertText(text) {
  const doc = DocumentApp.getActiveDocument();
  if (doc) {
    insertTextAtCursor(text);
    return;
  }
}

function base64ToFile(base64Data, mimeType, fileName) {
  // 将Base64数据解码为字节数组
  var bytes = Utilities.base64Decode(base64Data);

  var blob = Utilities.newBlob(bytes, mimeType);
  blob.setName(fileName);

  return blob;
}
