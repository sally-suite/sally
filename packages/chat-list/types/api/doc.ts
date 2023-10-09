import { IChatBody, IChatResult, IMessageBody } from "chat-list/types/chat";
import { ITableOption } from "./sheet";

export interface IChatWithPromptOptions {
    prompt: string;
    temperature: number;
}
export interface IDocService {
    insertTable: (value: string[][], options: ITableOption) => Promise<void>;
    insertText: (value: string) => Promise<void>;
    getSelectedText: () => Promise<string>;
    translateDocByGoogle: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet'
    ) => Promise<string>;
    translateDocByGpt: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet', style?: string
    ) => Promise<string>;
    chat: (body: IChatBody) => Promise<IChatResult>;
}
