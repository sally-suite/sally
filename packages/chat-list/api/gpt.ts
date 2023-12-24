import { IGptService } from '../types/api/gpt'
import { IChatBody, IChatResult, ICompletionsBody } from 'chat-list/types/chat';
import { isProd } from 'chat-list/utils';
import api from '.';

class GptServiceMock implements IGptService {
    speechToText: (value: string) => Promise<string>;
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
    completions: (body: ICompletionsBody) => Promise<string>;

}

export default new GptServiceMock();