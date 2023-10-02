import { IChatBody, ICompletionsBody, IMessageBody } from "chat-list/types/chat";
import { IUserOrderState } from "chat-list/types/license";

export type ColumnType = 'string' | 'number' | 'boolean';

export interface DataValidationColConfig {
  col: number,
  type: ColumnType,
  options: (string | number | boolean)[],
}

export interface IChatWithPromptOptions {
  prompt: string;
  temperature: number;
}
export interface SheetService {

  insertToDocOrSheet: (value: string) => Promise<void>;
  insertTableToDocOrSheet: (value: string[][]) => Promise<void>;
  insertTextToDocOrSheet: (value: string) => Promise<void>;
  translateDocByGoogle: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet'
  ) => Promise<string>;
  translateDocByGpt: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet', style?: string
  ) => Promise<string>;
  chatWithPrompt: (messages: IMessageBody[], options: IChatWithPromptOptions) => Promise<string>
}

const funs = [

  'insertToDocOrSheet',
  'insertTableToDocOrSheet',
  'insertTextToDocOrSheet',
  'translateDocByGpt',
  'translateDocByGoogle',
  'chatWithPrompt'
];

const obj = funs.reduce((pre, cur) => {
  return {
    [cur]: (...args: any[]) =>
      new Promise((resolve, reject) => {
        google.script.run
          .withSuccessHandler((result) => {
            resolve(result);
          })
          .withFailureHandler((error) => {
            reject(error);
          })
        [cur](...args);
      }),
    ...pre,
  };
}, {});

export default obj as SheetService;
