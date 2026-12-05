import sheetApi from '@api/sheet';
import userApi from '@api/user';
import { memoize } from 'chat-list/utils';

export const getHeaderList = async (sheetName = '') => {
    const values = await getValues(1, sheetName);
    if (!values || values.length <= 0) {
        return [];
    }
    return values[0];
};

export const getSheetDataInMarkdown = (data: string[][]) => {
    if (data.length == 0) {
        return '';
    }
    let markdown = '|';

    // Header row
    const headerRow = data[0];
    for (let i = 0; i < headerRow.length; i++) {
        markdown += ' ' + headerRow[i] + ' |';
    }

    markdown += '\n|';

    // Separator row
    for (let i = 0; i < headerRow.length; i++) {
        markdown += ' --- |';
    }

    markdown += '\n';

    // Data rows
    for (let i = 1; i < data.length; i++) {
        const rowData = data[i];
        for (let j = 0; j < rowData.length; j++) {
            markdown += ' ' + rowData[j] + ' |';
        }
        markdown += '\n';
    }

    return markdown;
};

export const getValues = async (limit?: number, sheetName?: string, options?: { range: 'all' | 'default'; includeFormulas?: boolean }): Promise<string[][]> => {
    const result = await sheetApi.getValues(limit, sheetName, options || { range: 'default', includeFormulas: false });
    return JSON.parse(result);
};

export const getValuesByRange = async (rowOrA1Notation: number | string, column?: number, numRows?: number, numColumns?: number, sheetName?: string, includeFormulas?: boolean): Promise<string[][]> => {
    const result = await sheetApi.getValuesByRange(rowOrA1Notation, column, numRows, numColumns, sheetName, includeFormulas);
    return JSON.parse(result);
};

export const setValuesByRange = async (values: string[][], rowOrA1Notation: number | string, column?: number, numRows?: number, numColumns?: number, sheetName?: string): Promise<void> => {
    await sheetApi.setValuesByRange(values, rowOrA1Notation, column, numRows, numColumns, sheetName);
};

export const getEmailWithCache = memoize(async () => {
    return await userApi.getEmail();
});

export const getSheetInfo = async () => {
    try {
        const sheet = await sheetApi.getSheetInfo();
        if (!sheet) {
            return '';
        }
        const sheetData = sheet.sheetInfo;

        const content = `
[ACTIVE SHEET]
${sheet.current}

[SELECTED RANGE]
${sheet.activeRange}

[ALL SHEETS INFO]
\`\`\`json
${JSON.stringify(sheetData, null, 2)}
\`\`\`
`;
        return content;
    } catch (e) {
        return '';
    }
};