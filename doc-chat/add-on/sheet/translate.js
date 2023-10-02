function translateSheetByGoogle(sourceLanguage, targetLanguage, mode) {
  const activeSpreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  // const sheet = activeSpreadsheet.getActiveSheet();
  const range = _getActiveRange();
  const values = range.getValues();

  // 将数据转换为 CSV 文本
  var csvContent = '';
  for (var i = 0; i < values.length; i++) {
    for (var j = 0; j < values[i].length; j++) {
      var cellValue = values[i][j];
      if (j > 0) {
        csvContent += '|';
      }
      csvContent += cellValue;
    }
    csvContent += '\n';
  }
  // 翻译 CSV 文本
  const translatedCSV = translateText(
    csvContent,
    sourceLanguage,
    targetLanguage
  );

  // 将翻译后的 CSV 转换为二维数组
  const translatedData = CSVToArray(translatedCSV);

  // 回填翻译后的数据到原始 Sheet
  if (!mode || mode == 'overwrite') {
    range.setValues(translatedData);
  } else {
    const destinationSheet = activeSpreadsheet.insertSheet();
    destinationSheet
      .getRange(1, 1, translatedData.length, translatedData[0].length)
      .setValues(translatedData);
  }
}

function translateText(text, sourceLanguage, targetLanguage) {
  var translatedText = LanguageApp.translate(
    text,
    sourceLanguage,
    targetLanguage
  );
  return translatedText;
}

function CSVToArray(csv) {
  var rows = csv.split('\n');
  var result = [];

  for (var i = 0; i < rows.length - 1; i++) {
    var row = rows[i].split('|');
    if (row.length <= 0) {
      continue;
    }
    result.push(row);
  }
  return result;
}

const transDataPrompt = `
This is JSON format data , I need you to translate it to {{targetLanguage}} in a {{style}} style,output new data.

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

function buildTransLateMessages(sourceLanguage, targetLanguage, style) {
  const data = getSheetDataInJson();
  const prompt = _template(transDataPrompt, {
    sourceLanguage,
    targetLanguage,
    style,
    tableData: JSON.stringify(data),
  });
  const context = {
    role: 'system',
    content: prompt,
  };

  return [context];
}

function translateSheetByGpt(sourceLanguage, targetLanguage, mode, style) {
  const activeSpreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const range = _getActiveRange();
  const messages = buildTransLateMessages(
    sourceLanguage,
    targetLanguage,
    style
  );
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
  if (!mode || mode == 'overwrite') {
    range.setValues(value);
  } else {
    const destinationSheet = activeSpreadsheet.insertSheet();
    destinationSheet
      .getRange(1, 1, value.length, value[0].length)
      .setValues(value);
  }
}
