import { ITableOption } from "./sheet";

export interface IChatWithPromptOptions {
    prompt: string;
    temperature: number;
}

export interface IInsertTextOption {
    // 纯文本
    text?: string;
    type?: 'text' | 'html' | 'title' | 'paragraph' | 'markdown';
    position?: 'End' | 'After' | 'Replace';
}

export interface IDocService {
    insertTable: (value: string[][], options: ITableOption) => Promise<void>;
    insertText: (value: string, opitions?: IInsertTextOption) => Promise<void>;
    insertFootnote: (footnote: Footnote) => Promise<void>;
    generateDocumentReferences: (options?: any) => Promise<any>;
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
    setTitle: (headerText: string, options: {
        level: number,
        fontSize: number, // pt
        lineSpacing: number, // 行距，根据lineSpacingUnit决定单位
        lineSpacingUnit?: 'lines' | 'points', // 行距单位，默认为points
        fontFamily: string,
        spacingBefore: number, // 段前间距
        spacingAfter: number, // 段后间距
        spacingUnit?: 'lines' | 'points', // 间距单位，默认为points
        fontWeight: string,
        color: string,
        textAlignment?: 'left' | 'center' | 'right' | 'justify',
    }) => Promise<void>;
    setParagraphs: (options: {
        fontSize: number,
        lineSpacing: number,
        lineSpacingUnit?: 'lines' | 'points',
        fontFamily: string,
        spacingBefore: number,
        spacingAfter: number,
        spacingUnit?: 'lines' | 'points',
        fontWeight: string,
        color: string,
        firstLineIndent: number,
        firstLineIndentUnit?: 'characters' | 'points',
        textAlignment?: 'left' | 'center' | 'right' | 'justify',
        skipEmptyParagraphs?: boolean, // 是否跳过空段落
        skipTables: true, // 是否跳过表格
    }) => Promise<void>;
    setImageStyle: (option: {
        alignment: "left" | "center" | "right"
        width?: number
        height?: number
        caption?: boolean
    }) => Promise<void>;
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

export interface PublicationInfo {
    summary: string;  // 简介
    authors?: PublicationAuthor[];  // 作者数组
    resources?: Resource[];  // 相关资源数组
    publicationYear?: number;  // 出版年份
    journalName?: string;  // 期刊名称
    volume?: string;  // 卷号
    pages?: string;  // 页码
    doi?: string;  // DOI（数字对象标识符）
    // 可以根据需要添加其他属性
}


export interface Resource {
    title: string;
    file_format: string;
    link: string;
}

export interface Author {
    lastName: string;
    initials: string;
}

export interface PublicationAuthor {
    name: string;
    link: string;
    serpapi_scholar_link: string;
    author_id: string;
}

export interface Journal {
    name?: string;
    volume?: string;
    pages?: string;
}

export interface Footnote {
    authors: Author[];
    year: number;
    title: string;
    url: string;
    journal?: Journal;
}
