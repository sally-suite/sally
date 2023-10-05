import { IChatBody, IChatResult, ICompletionsBody } from "chat-list/types/chat";
import { IUserOrderState } from "chat-list/types/license";
export type ColumnType = 'string' | 'number' | 'boolean';

export interface DataValidationColConfig {
    col: number,
    type: ColumnType,
    options: (string | number | boolean)[],
}

export interface ITableOption {
    headerRowColor: string,
    headerFontColor: string,
    firstRowColor: string,
    secondRowColor: string,
    footerRowColor: string,
    borderColor: string,
    rowFontColor: string,
    theme: string;
}

export interface ISheetService {
    initSheet: (name: string, titles: string[], options?: ITableOption) => Promise<void>;
    getEmail: () => Promise<string>;
    formatTable: (options?: ITableOption) => Promise<void>;
    getHeaderList: () => Promise<string[]>;
    AddChart: (
        type: string,
        title: string,
        xAxisTitle: string,
        yAxisTitle: string,
        yAxisTitles: string[],
        isStacked: 'false' | 'true'
    ) => Promise<void>;
    initDataValidationAfterRow: (row: number, colConfigs: DataValidationColConfig[], urls: string[]) => Promise<void>
    getSheetDataInMarkdown: () => Promise<string>;
    chat: (body: IChatBody) => Promise<IChatResult>;
    completions: (body: ICompletionsBody) => Promise<string>;
    translateSheetByGoogle: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet'
    ) => void;
    translateSheetByGpt: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet', style?: string
    ) => void;
    translateText: (text: string, sourceLanguage: string, targetLanguage: string) => Promise<string>;
    setFormulaInRange: (formula: string) => void;
    transposeTable: () => Promise<void>;
    getSheetDataInJson: (limit?: number) => Promise<string[][]>;
    setSheetDataInJson: (values: string[][]) => Promise<void>;
    editSheetByGpt: (input: string) => Promise<void>;
    insertImage: (dataUrl: string) => Promise<void>;
    saveUserProperty: (key: string, value: string) => Promise<void>;
    getUserProperty: (key: string) => Promise<string>;
    getRowColNum: () => Promise<{ rowNum: number, colNum: number }>;
    checkUser: () => Promise<IUserOrderState>;
    getRangeA1Notation: () => Promise<string>;
    updateApiLimit: () => Promise<string>;
    showModalDialog: (file: string, title: string, width?: number, height?: number, callback?: (args: any) => void) => Promise<void>;
    insertToSelectedCells: (value: string) => Promise<void>;
    insertToDocOrSheet: (value: string) => Promise<void>;
    insertTableToDocOrSheet: (value: string[][], options: ITableOption) => Promise<void>;
    insertTextToDocOrSheet: (value: string) => Promise<void>;
    speechToText: (value: string) => Promise<string>;
}
