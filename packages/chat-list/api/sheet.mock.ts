import { IChatBody, IChatResult, ICompletionsBody } from 'chat-list/types/chat';
import { IUserOrderState } from 'chat-list/types/license';
import { DataValidationColConfig, ITableOption, ISheetService } from '../types/api/sheet'
import { isProd } from 'utils';
import api from '.';

class SheetServiceMock implements ISheetService {
  translateSheetByGpt: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet', style?: string) => void;
  updateApiLimit: () => Promise<string>;
  showModalDialog: (file: string, title: string, width?: number, height?: number) => Promise<void>;
  insertToSelectedCells: (value: string) => Promise<void>;
  insertToDocOrSheet: (value: string) => Promise<void>;
  insertTableToDocOrSheet: (value: string[][], options: ITableOption) => Promise<void>;
  sleep() {
    return new Promise((resolve) => {
      setTimeout(resolve, 2000);
    });
  }
  getEmail = (): Promise<string> => {
    return Promise.resolve('hongyin163@gmail.com');
  };
  initSheet: (name: string, titles: string[], options?: ITableOption) => Promise<void> = () => void 0;
  formatTable: (options?: ITableOption) => Promise<void> = () => void 0;
  getHeaderList: () => Promise<string[]> = () => {
    return Promise.resolve(['Year', 'Revenue'])
  };
  AddChart: (type: string, title: string, xAxisTitle: string, yAxisTitle: string, yAxisTitles: string[]) => Promise<void> = () => void 0;
  initDataValidationAfterRow: (row: number, colConfigs: DataValidationColConfig[], urls: string[]) => Promise<void> = () => void 0;
  getSheetDataInMarkdown: () => Promise<string> = () => {
    return Promise.resolve(`|Year|Revenue|
    |---|---|
    |2001|15930.00$|
    |2002|12766.00$|
    |2003|21893​​.00$|
    |2004|24922.00$|
    |2005|358595.00$|
    |2006|482503.00$|
    |2007|541379.00$|
    |2008|437635.00$|
    |2009|777742.00$|
    |2010|1240346.00$|`)
  };
  chat: (chatBody: IChatBody) => Promise<IChatResult> = async (chatBody: IChatBody) => {
    const { messages = [], temperature = 0, ...rest } = chatBody;
    if (!isProd()) {
      console.log('chat input', JSON.stringify(chatBody));
    }
    const result = await api.chat({
      data: {
        messages,
        temperature,
        ...rest
      }
    });
    return result;
  };
  completions: (body: ICompletionsBody) => Promise<string> = async (body: ICompletionsBody) => {
    const { prompt = '', temperature = 0, ...rest } = body;
    if (!isProd()) {
      console.log('completions input', prompt);
    }
    const result = await api.completions({
      data: {
        prompt,
        temperature,
        ...rest
      }
    });
    return result;
  };
  translateSheetByGoogle: (sourceLanguage: string, targetLanguage: string) => void = () => void 0;
  translateText: (text: string, sourceLanguage: string, targetLanguage: string) => Promise<string> = () => void 0;
  setFormulaInRange: (formula: string) => void = () => void 0;
  transposeTable: () => Promise<void> = () => void 0;
  getSheetDataInJson: () => Promise<string[][]> = () => {
    return Promise.resolve([
      [
        "City",
        "Sales",
        "Orders",
        "Revenue"
      ],
      [
        "Denver",
        "$6,600",
        33,
        1800
      ],
      [
        "Dallas",
        "$6,500",
        34,
        1900
      ],
      [
        "Houston",
        "$6,200",
        35,
        1800
      ],
      [
        "Phoenix",
        "$6,000",
        32,
        1700
      ],
      [
        "Huntsville",
        "$5,800",
        31,
        1600
      ]
    ] as unknown as string[][]);
  };
  setSheetDataInJson: (values: string[][]) => Promise<void> = () => void 0;
  editSheetByGpt: (input: string) => Promise<void> = () => void 0;
  insertImage: (dataUrl: string) => Promise<void> = () => void 0;
  saveUserProperty: (key: string, value: string) => Promise<void> = async () => {
    await this.sleep()
    return Promise.resolve();
  };
  getUserProperty: (key: string) => Promise<string> = () => void 0;
  getRowColNum: () => Promise<{ rowNum: number; colNum: number; }> = () => {
    return Promise.resolve({
      rowNum: 5,
      colNum: 6
    })
  };
  checkUser = async (): Promise<IUserOrderState> => {
    await this.sleep();
    return Promise.resolve({
      state: 'free',
      email: 'hongyin163@gmail.com',
      order: null,
      version: 'standard',
      gpt: 0,
      exp: Date.now(),
      gptLimit: 12,
      noApiKey: true,
    } as unknown as IUserOrderState)
  };
  getRangeA1Notation = async () => {
    return "A1:F5"
  };
  insertTextToDocOrSheet = async () => {
    await this.sleep();
  };
  speechToText = async (audio: string): Promise<string> => {
    const result: any = await api.speechToText({
      data: {
        audio
      }
    })
    if (!isProd()) {
      console.log('speechToText output', result);
    }
    return result;
  };
}
export default new SheetServiceMock();