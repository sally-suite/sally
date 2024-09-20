import { IChatBody, IChatResult, ICompletionsBody } from "chat-list/types/chat";
import { ITableOption } from "./sheet";

export interface IChatWithPromptOptions {
    prompt: string;
    temperature: number;
}
export interface IDocService {
    insertTable: (value: string[][], options: ITableOption) => Promise<void>;
    insertText: (value: string) => Promise<void>;
    insertImage: (base64: string, width?: number, height?: number, altTitle?: string, altDescription?: string, position?: string) => Promise<void>;
    getSelectedText: () => Promise<string>;
    getDocumentContent: () => Promise<string>;
    registSelectEvent?: (callback: (text: string, type?: string) => void) => () => void;
    showSidePanel: (name: string, type: string) => Promise<void>;
    getSelectedImageInfo: () => Promise<{ title: string, description: string }>;
    deselect: () => void;
    insertTitle: (title: string, headingLevel: number) => Promise<void>;
    insertParagraph: (text?: string | string[]) => Promise<void>;
    removeLineBreaks: () => Promise<void>;
    openDialog: (url: string, options?: any, callback?: (result: any) => void) => Promise<void>;
    runScript: (script: string) => Promise<any>;
}


export interface IChapterItem {
    type?: 'cover' | 'overview' | 'page' | 'end',
    title: string;
    subtitle?: string;
    text?: string;
    image?: {
        src: string;
        width?: number;
        height?: number;
    };
}