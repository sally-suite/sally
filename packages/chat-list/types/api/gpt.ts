import { IChatBody, IChatResult, ICompletionsBody } from "chat-list/types/chat";

export interface IGptService {
    speechToText: (value: string) => Promise<string>;
    chat: (body: IChatBody) => Promise<IChatResult>;
    completions: (body: ICompletionsBody) => Promise<string>;
}