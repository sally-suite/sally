import { IMessageBody } from "chat-list/types/chat";

export interface IChatWithPromptOptions {
    prompt: string;
    temperature: number;
}
export interface IDocService {
    insertTable: (value: string[][]) => Promise<void>;
    insertText: (value: string) => Promise<void>;
    translateDocByGoogle: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet'
    ) => Promise<string>;
    translateDocByGpt: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet', style?: string
    ) => Promise<string>;
    chatWithPrompt: (messages: IMessageBody[], options: IChatWithPromptOptions) => Promise<string>
}
