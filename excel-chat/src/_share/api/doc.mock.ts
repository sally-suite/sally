import { IChatBody, IChatResult, ICompletionsBody, IMessageBody } from 'chat-list/types/chat';
import { IUserOrderState } from 'chat-list/types/license';
import { IChatWithPromptOptions, IDocService } from 'chat-list/types/api/doc'
import { insertText, insertTable, getSelectedText } from '../add-on/doc'
import { isProd } from 'chat-list/utils';
import api from './index';

class SheetServiceMock implements IDocService {
  insertTable = insertTable;
  insertText = insertText;
  getSelectedText = getSelectedText;
  translateDocByGoogle: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet') => Promise<string>;
  translateDocByGpt: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet', style?: string) => Promise<string>;
  chatWithPrompt: (messages: IMessageBody[], options: IChatWithPromptOptions) => Promise<string>;
  sleep() {
    return new Promise((resolve) => {
      setTimeout(resolve, 2000);
    });
  }
  chat = async (chatBody: IChatBody): Promise<IChatResult> => {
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
}
export default new SheetServiceMock();