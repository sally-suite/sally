import { IMessageBody } from 'chat-list/types/chat';
import { IDocService, IChatWithPromptOptions } from '../types/api/doc';

class SheetServiceMock implements IDocService {
    insertToDocOrSheet: (value: string) => Promise<void>;
    insertTableToDocOrSheet: (value: string[][]) => Promise<void>;
    insertTextToDocOrSheet: (value: string) => Promise<void>;
    translateDocByGoogle: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet') => Promise<string>;
    translateDocByGpt: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet', style?: string) => Promise<string>;
    chatWithPrompt: (messages: IMessageBody[], options: IChatWithPromptOptions) => Promise<string>;

}
export default new SheetServiceMock();