import sheetApi from '@api/sheet'
import userApi from '@api/user'

import { arrayToMarkdownTable, columnNum2letter, memoize, numberToLetter, parseCellAddress } from 'chat-list/utils';
import { cacheInTime } from 'chat-list/utils';

export const getHeaderList = async () => {
    const values = await getValues(1);
    return values[0];
}

export const getSheetDataInMarkdown = (data: string[][]) => {
    if (data.length == 0) {
        return '';
    }
    let markdown = '|';

    // 获取表头
    const headerRow = data[0];
    for (let i = 0; i < headerRow.length; i++) {
        markdown += ' ' + headerRow[i] + ' |';
    }

    markdown += '\n|';

    // 添加分隔符
    for (let i = 0; i < headerRow.length; i++) {
        markdown += ' --- |';
    }

    markdown += '\n';

    // 添加数据行
    for (let i = 1; i < data.length; i++) {
        const rowData = data[i];
        for (let j = 0; j < rowData.length; j++) {
            markdown += ' ' + rowData[j] + ' |';
        }
        markdown += '\n';
    }

    return markdown;
}

export const getValues = async (limit?: number, sheetName?: string, options: { range: 'all' | 'default' } = { range: 'default' }): Promise<string[][]> => {
    const result = await sheetApi.getValues(limit, sheetName, options || { range: 'default' });
    return JSON.parse(result);
}

export const getValuesByRange = async (rowOrA1Notation: number | string, column?: number, numRows?: number, numColumns?: number): Promise<string[][]> => {
    const result = await sheetApi.getValuesByRange(rowOrA1Notation, column, numRows, numColumns);
    return JSON.parse(result);
}

export const getEmailWithCache = memoize(async () => {
    return await userApi.getEmail();
});

export const getSheetInfo = async () => {
    let selectedRange;
    const range = await sheetApi.getActiveRange();
    if (range.colNum > 1 || range.rowNum > 1) {
        selectedRange = `
SELECTED RANGE:${range.address}.

SELECTED DATA:
${JSON.stringify(range.values)}`
    } else {
        selectedRange = `SELECTED DATA: NONE`;
    }

    const sheet = await sheetApi.getSheetInfo();
    const heads = await getHeaderList();
    if (heads.length <= 0 || (heads.filter(p => !p).length / heads.length) > 0.5) {
        return (`NOT FOUND SHEET INFO:\nNot find any header in active sheet,if the task need headers,DO NOT CALL tools, LET THE USER CHECK the data range.`);
    }
    // const sampleData = await getValues(2, sheet.current);
    const dataRangeCells = await sheetApi.getRangeA1Notation();
    const headerInDataRange = 'Yes';
    const start = dataRangeCells.split(':')[0];
    const { column, row } = parseCellAddress(start);
    const headers = heads.map((h, i) => {
        const letter = numberToLetter(column + i + 1)
        return `${h}<${letter}${row}>`
    }).join(' , ');

    let sampleData;

    if (headerInDataRange === 'Yes') {
        const values = await getValuesByRange(dataRangeCells);
        sampleData = values.slice(0, 3);
    } else {
        const values = await getValuesByRange(dataRangeCells);
        sampleData = [heads].concat(values.slice(0, 2));
    }
    sampleData = sampleData.map(p => p.map((q) => {
        if (typeof q === 'string') {
            return q.substring(0, 10)
        } else {
            return q;
        }
    }));

    const content = `
[SHEET INFO]
Spreadsheet include sheets :${sheet.sheets.join(' , ')}

Active sheet is ${sheet.current}

Here is the information about data range in active sheet:

1. Data range cells: ${dataRangeCells}
2. Header names: ${headers}
3. Header in data range: ${headerInDataRange}

SHEET DATA SAMPLE:

${JSON.stringify(sampleData, null, 2)}

${selectedRange}
`;
    return content;
}