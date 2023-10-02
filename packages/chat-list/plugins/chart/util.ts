import { template } from 'chat-list/utils';
import genGChartPrompt from './promps/gen-gchart/v1.md';
import genEChartPrompt from './promps/gen-echart/v2.md'
import sheetApi from '@api/sheet';
import getFunctions from './promps/functions'
import { ChatCompletionFunctions, IMessageBody } from 'chat-list/types/chat';
export const buildGoogleChartMessage = async (input: string): Promise<{
    messages: IMessageBody[],
    functions: ChatCompletionFunctions[],
}> => {
    const titles = await sheetApi.getHeaderList();
    const functions: ChatCompletionFunctions[] = getFunctions(titles);
    // const data = await sheetApi.getSheetDataInMarkdown();
    const prompt = template(genGChartPrompt, {
        titles: titles.join(','),
        input,
    })

    const context: IMessageBody = {
        role: 'system',
        content: prompt
    }

    const messages: IMessageBody[] = [
        context
    ]
    return {
        messages,
        functions
    }
}

export const buildEChartMessage = async (input: string) => {

    const data = await sheetApi.getSheetDataInJson();
    const prompt = template(genEChartPrompt, {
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