import { chat } from 'chat-list/service/message';
import promptSetting from './prompt'
import docApi from '@api/doc'

type PromptType = keyof typeof promptSetting;

export const callPrompt = async (code: PromptType): Promise<string> => {
    const prompt = promptSetting[code];
    const text = await docApi.getSelectedText();
    if (!text) {
        throw new Error('Please select text')
    }
    const result = await chat({
        temperature: 0.8,
        messages: [
            {
                role: 'system',
                content: `${prompt}\n Returns the language type entered by the user if the user did not specify one.`
            },
            {
                role: 'user',
                content: text,
            }]
    });
    return result?.content;
}