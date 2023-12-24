import { IGptService } from 'chat-list/types/api/gpt'
import { IChatBody, IChatResult, ICompletionsBody } from 'chat-list/types/chat';
import { isProd } from 'chat-list/utils';
import api from '.';

class GptServiceMock implements IGptService {
    speechToText = async (audio: string): Promise<string> => {
        const result: any = await api.speechToText({
            data: {
                audio
            }
        })
        if (!isProd()) {
            console.log('speechToText output', result);
        }
        return result;
    };
    chat: (chatBody: IChatBody) => Promise<IChatResult> = async (chatBody: IChatBody) => {
        const { messages = [], temperature = 0, ...rest } = chatBody;
        if (!isProd()) {
            console.log('chat input', JSON.stringify(chatBody));
        }
        const result = await api.chat({
            data: {
                messages,
                temperature,
                ...rest
            }
        });
        return result;
    };
    completions: (body: ICompletionsBody) => Promise<string> = async (body: ICompletionsBody) => {
        const { prompt = '', temperature = 0, ...rest } = body;
        if (!isProd()) {
            console.log('completions input', prompt);
        }
        const result = await api.completions({
            data: {
                prompt,
                temperature,
                ...rest
            }
        });
        return result;
    };

}

export default new GptServiceMock();