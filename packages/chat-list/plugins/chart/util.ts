import { template } from 'chat-list/utils';
import genGChartPrompt from './promps/gen-gchart/v1.md';
import genEChartPrompt from './promps/gen-echart/v2.md'
import sheetApi from '@api/sheet';
import { getHeaderList } from 'chat-list/service/sheet'
import getFunctions from './promps/functions'
import { ChatCompletionFunctions, IMessageBody } from 'chat-list/types/chat';
import { getValues } from 'chat-list/service/sheet'

export const buildGoogleChartMessage = async (input: string): Promise<{
    messages: IMessageBody[],
    functions: ChatCompletionFunctions[],
}> => {
    const titles = await getHeaderList();
    const functions: ChatCompletionFunctions[] = getFunctions(titles);
    const prompt = template(genGChartPrompt, {
        titles: titles.join(','),
        input,
    })

    const context: IMessageBody = {
        role: 'user',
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

    const data = await getValues();
    const prompt = template(genEChartPrompt, {
        input,
        tableData: JSON.stringify(data)
    })

    const context = {
        role: 'user',
        content: prompt
    }

    return [
        context
    ]
}