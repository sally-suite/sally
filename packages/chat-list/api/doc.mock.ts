import { IMessageBody } from 'chat-list/types/chat';
import { IDocService, IChatWithPromptOptions } from '../types/api/doc';

class SheetServiceMock implements IDocService {
    insertTable: (value: string[][]) => Promise<void>;
    insertText: (value: string) => Promise<void>;
    translateDocByGoogle: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet') => Promise<string>;
    translateDocByGpt: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet', style?: string) => Promise<string>;
    chatWithPrompt: (messages: IMessageBody[], options: IChatWithPromptOptions) => Promise<string>;

}
export default new SheetServiceMock();