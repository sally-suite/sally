import convertTmp from './prompts/convert-data.md'
import formatTmp from './prompts/format-data.md'
import { template } from 'chat-list/utils';
import { getHeaderList } from 'chat-list/service/sheet'

export const buildFormatPrompt = async () => {
    const columns = await getHeaderList();
    const prompt = template(convertTmp, {
        columns: columns.join(',')
    })
    return prompt;
}

export const buildExtractMessage = async (content: string) => {
    const columns = await getHeaderList();
    const prompt = template(formatTmp, {
        columns: columns.join(','),
        content
    })
    return [{
        role: 'user',
        content: prompt
    }];
}