import { IChatBody, IChatResult, ICompletionsBody } from 'chat-list/types/chat';
import { IUserOrderState } from 'chat-list/types/license';
import { ISheetService, DataValidationColConfig, ITableOption, } from 'chat-list/types/api/sheet';
import api from './index';
import { isProd } from 'chat-list/utils';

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
  chat = async (chatBody: IChatBody): Promise<IChatResult> => {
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
    // return Promise.resolve([
    //   [
    //     '指标',
    //     '居民消费价格指数(上年=100)',
    //     '城市居民消费价格指数(上年=100)',
    //     '农村居民消费价格指数(上年=100)',
    //     '商品零售价格指数(上年=100)',
    //     '工业生产者出厂价格指数(上年=100)',
    //     '工业生产者购进价格指数(上年=100)',
    //   ],
    //   ['2022年', 102, 102, 102, 102.7, 104.1, 106.1],
    //   ['2021年', 100.9, 101, 100.7, 101.6, 108.1, 111],
    //   ['2020年', 102.5, 102.3, 103, 101.4, 98.2, 97.7],
    //   ['2019年', 102.9, 102.8, 103.2, 102, 99.7, 99.3],
    //   ['2018年', 102.1, 102.1, 102.1, 101.9, 103.5, 104.1],
    //   ['2017年', 101.6, 101.7, 101.3, 101.1, 106.3, 108.1],
    //   ['2016年', 102, 102.1, 101.9, 100.7, 98.6, 98],
    //   ['2015年', 101.4, 101.5, 101.3, 100.1, 94.8, 93.9],
    //   ['2014年', 102, 102.1, 101.8, 101, 98.1, 97.8],
    //   ['2013年', 102.6, 102.6, 102.8, 101.4, 98.1, 98],
    // ] as unknown as string[][]);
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