import { IChatBody, IChatResult, ICompletionsBody } from 'chat-list/types/chat';
import { IDocService } from 'chat-list/types/api/doc';
import { isProd } from 'chat-list/utils';
import api from '.';

class SheetServiceMock implements IDocService {
    getSelectedText = async () => {
        return 'the Users table stores information about each user, such as their username, email, and password. The Tasks table stores information about each task, including its title, description, due date, and status.'
    }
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
        debugger;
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
    insertTable = async (value: string[][]) => {
        return;
    };
    insertText = async (value: string) => {
        return;
    };
    getDocumentContent = async (value: string) => {
        return 'the Users table stores information about each user, such as their username, email, and password. The Tasks table stores information about each task, including its title, description, due date, and status.'
    };
}
export default new SheetServiceMock();