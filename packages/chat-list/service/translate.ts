import sheeApi from '@api/sheet'
import { chat, completions } from 'chat-list/service/message';
import { getValues } from 'chat-list/service/sheet';
import { extractJsonDataFromMd, isTwoDimensionalArray, template } from '../utils';

export async function translateSheetByGoogle(sourceLanguage: string, targetLanguage: string, mode?: string) {
    // const activeSpreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    // const sheet = activeSpreadsheet.getActiveSheet();
    // const range = _getActiveRange();
    const values = await getValues();

    // 将数据转换为 CSV 文本
    let csvContent = '';
    for (let i = 0; i < values.length; i++) {
        for (let j = 0; j < values[i].length; j++) {
            const cellValue = values[i][j];
            if (j > 0) {
                csvContent += '|';
            }
            csvContent += cellValue;
        }
        csvContent += '\n';
    }
    // 翻译 CSV 文本
    const translatedCSV = await sheeApi.translateText(
        csvContent,
        sourceLanguage,
        targetLanguage
    );

    // 将翻译后的 CSV 转换为二维数组
    const translatedData = CSVToArray(translatedCSV);

    // 回填翻译后的数据到原始 Sheet
    if (!mode || mode == 'overwrite') {
        sheeApi.setValues(translatedData);
    } else {
        // const destinationSheet = activeSpreadsheet.insertSheet();
        // destinationSheet
        //     .getRange(1, 1, translatedData.length, translatedData[0].length)
        //     .setValues(translatedData);
    }
}


function CSVToArray(csv: string) {
    const rows: string[] = csv.split('\n');
    const result = [];

    for (let i = 0; i < rows.length - 1; i++) {
        const row = rows[i].split('|');
        if (row.length <= 0) {
            continue;
        }
        result.push(row);
    }
    return result;
}

const transDataPrompt = `You're a translation expert, I need you to translate user input to {{targetLanguage}} language using {{style}} style.  
  
RULES:

- input data is in json formt
- output data is in json format
- output data should be in the same format as the original data

Output data in JSON format like this:
\`\`\`json
[
    ["comumn1","comumn2"],
    ["value1","value2"]
]
\`\`\`
  `;

function buildTransLateMessages(data: string[][], sourceLanguage: string, targetLanguage: string, style: string) {
    const tableData = JSON.stringify(data, null, 2);
    const prompt = template(transDataPrompt, {
        sourceLanguage,
        targetLanguage,
        style
    });
    const context = {
        role: 'system',
        content: prompt,
    };

    return [
        context,
        {
            role: 'user',
            content: `
            User input data :
            \`\`\`json
            ${tableData}
            \`\`\`
            `
        }];
}

export async function translateSheetByGpt(
    sourceLanguage: string,
    targetLanguage: string,
    mode?: 'overwrite' | 'new-sheet',
    style?: string,
    sheetName?: string,
    sheetNumber?: number
) {
    // const activeSpreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const values = await getValues(0, sheetName, sheetNumber);
    const messages: any = buildTransLateMessages(
        values,
        sourceLanguage,
        targetLanguage,
        style || 'Formal'
    );
    const result = await chat({
        messages,
        temperature: 0.5,
    });
    const data = extractJsonDataFromMd(result.content);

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
    if (isTwoDimensionalArray(value)) {
        if (!mode || mode == 'overwrite') {
            sheeApi.setValues(value);
        } else {
            const name = 'Sheet' + (Math.random() * 100).toFixed(0)
            await sheeApi.initSheet(name,);
            await sheeApi.setValues(value, name);
            // const destinationSheet = activeSpreadsheet.insertSheet();
            // destinationSheet
            //     .getRange(1, 1, value.length, value[0].length)
            //     .setValues(value);
        }
    } else {
        throw new Error(`The result from GPT is ${value}, there may be something wrong, you can retry it.`);
    }
}
