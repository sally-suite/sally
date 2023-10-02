const editDataPrompt = `This is JSON format data , I need you to edit the data according to user's input ,output new data.

JSON Data:
\`\`\`
{{tableData}}
\`\`\`

Output format like this:
\`\`\`
{
  "data":[
    ["comumn1","comumn2"],
    ["value1","value2"]
  ]
}
\`\`\`

`;

function getSheetDataInJson(limit) {
  const sheet = _getActiveSheet();
  let range = _getActiveRange();
  if (!limit) {
    return range.getValues();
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
  return range.getValues();
}

function setSheetDataInJson(values) {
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

function buildEditMessages(input) {
  const data = getSheetDataInJson();
  const prompt = _template(editDataPrompt, {
    input,
    tableData: JSON.stringify(data),
  });
  const context = {
    role: 'system',
    content: prompt,
  };

  return [
    context,
    {
      role: 'user',
      content: input,
    },
  ];
}

function editSheetByGpt(input) {
  const messages = buildEditMessages(input);
  const result = chat({
    messages,
    temperature: 0,
  });
  const data = _extractJsonDataFromMd(result);
  if (!data) {
    throw new Error(`I'm sorry, I can't deal with your request.`);
  }
  let value = data;
  if (!Array.isArray(data)) {
    if (Array.isArray(data.data)) {
      value = data.data;
    } else {
      throw new Error(`I'm sorry, I can't deal with your request.`);
    }
  }
  setSheetDataInJson(value);
}

function editSheet() {
  editSheetByGpt('I want to you to help to translate data to english');
}
