function base64ToFile(base64Data, mimeType, fileName) {
  // 将Base64数据解码为字节数组
  var bytes = Utilities.base64Decode(base64Data);

  var blob = Utilities.newBlob(bytes, mimeType);
  blob.setName(fileName);

  return blob;
}

function getMimeType(base64Url) {
  if (base64Url.startsWith('http')) {
    return 'image/png';
  }
  const matches = base64Url.match(
    /^data:([a-zA-Z0-9]+\/[a-zA-Z0-9-+.]+);base64,/
  );
  if (matches && matches.length > 1) {
    return matches[1];
  }
  return null;
}
