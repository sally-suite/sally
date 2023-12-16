function convertToSpreadsheetCode(headers) {
  const spreadsheetCodes = [];

  // 将数字转换为对应的字母组合
  function getColumnCode(index) {
    let columnCode = "";

    while (index > 0) {
      const remainder = (index - 1) % 26;
      columnCode = String.fromCharCode(65 + remainder) + columnCode;
      index = Math.floor((index - 1) / 26);
    }

    return columnCode;
  }

  // 添加第一行，即列字母代码
  const columnCodes = headers.map((header, index) => getColumnCode(index + 1));
  spreadsheetCodes.push(columnCodes);

  // 添加第二行，即原始表头
  spreadsheetCodes.push(headers);

  return spreadsheetCodes;
}

// 示例用法
const headers = [
  "city",
  "sales",
  "order",
  "item",
  "quantity",
  "city",
  "sales",
  "order",
  "item",
  "quantity",
  "city",
  "sales",
  "order",
  "item",
  "quantity",
  "city",
  "sales",
  "order",
  "item",
  "quantity",
  "city",
  "sales",
  "order",
  "item",
  "quantity",
  "city",
  "sales",
  "order",
  "item",
  "quantity",
];
const result = convertToSpreadsheetCode(headers);

console.log(result);
