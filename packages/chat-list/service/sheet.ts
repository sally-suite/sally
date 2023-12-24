import sheetApi from '@api/sheet'
import userApi from '@api/user'

import { memoize } from 'chat-list/utils';

export const getHeaderList = async () => {
    const values = await getValues(1);
    return values[0];
}

export const getSheetDataInMarkdown = (data: string[][]) => {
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

export const getValues = async (limit?: number): Promise<string[][]> => {
    const result = await sheetApi.getValues(limit);
    return JSON.parse(result);
}

export const getEmailWithCache = memoize(async () => {
    return await userApi.getEmail();
});