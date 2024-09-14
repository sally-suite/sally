import { IChatBody, IChatResult, ICompletionsBody } from "chat-list/types/chat";
import { ITableOption } from "./sheet";

export interface IChatWithPromptOptions {
    prompt: string;
    temperature: number;
}

export interface ISlideItem {
    type?: 'cover' | 'overview' | 'slide' | 'section' | 'end',
    title: string;
    subtitle?: string;
    text?: string;
    list?: { title: string, description: string }[];
    image?: {
        src: string;
        width?: number;
        height?: number;
    }[];
    notes?: string;
}

export interface ISlideService {
    insertTable: (value: string[][], options: ITableOption) => Promise<void>;
    insertText: (value: string) => Promise<void>;
    insertImage: (base64: string, width?: number, height?: number, altTitle?: string, altDescription?: string) => Promise<void>;
    getSelectedText: () => Promise<string>;
    getDocumentContent: () => Promise<string>;
    registSelectEvent?: (callback: (text: string) => void) => Promise<void>;
    showSidePanel: (name: string, type: string) => Promise<void>;
    getSelectedImageInfo: () => Promise<{ title: string, description: string }>;
    generateSlide: (items: ISlideItem[]) => Promise<void>;
    createPage: (title: string, text: string, list?: string[], image?: { src: string, width?: number, height?: number }, notes?: string) => Promise<void>;
    createCover: (title: string, subTitle: string,) => Promise<void>;
    createEnd: (title: string, content: string,) => Promise<void>;
    deselect: () => void;
    getSlidesText: (id?: string) => Promise<{ id: string, texts: string[] }[]>;
    getSlides: (isSelected: boolean) => Promise<{ id: string }[]>;
    setSpeakerNote: (id: string, content: string) => Promise<void>;
    getSelectedSlides: () => Promise<{ id: string, num: number, texts: string[] }[]>;
    insertSlidesFromBase64?: (bae64: string) => Promise<void>;
    runScript: (script: string) => Promise<void>;
}
