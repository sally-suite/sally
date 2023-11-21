import convertTmp from './prompts/convert-data.md'
import { template } from 'chat-list/utils';
import { getHeaderList } from 'chat-list/service/sheet'

export const buildFormatPrompt = async () => {
    const columns = await getHeaderList();
    const prompt = template(convertTmp, {
        columns: columns.join(',')
    })
    return prompt;
}