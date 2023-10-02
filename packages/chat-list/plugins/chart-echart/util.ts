import { template } from 'chat-list/utils';
import genChartPrompt from './promps/gen-echart/v2.md';
import sheetApi from '@api/sheet';

export const buildChartMessage = async (input: string) => {

    const data = await sheetApi.getSheetDataInJson();
    const prompt = template(genChartPrompt, {
        input,
        tableData: JSON.stringify(data)
    })

    const context = {
        role: 'system',
        content: prompt
    }

    return [
        context
    ]
}