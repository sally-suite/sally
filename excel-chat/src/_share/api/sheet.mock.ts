import { IChatBody, IChatResult, ICompletionsBody } from 'chat-list/types/chat';
import { IUserOrderState } from 'chat-list/types/license';
import { ISheetService, DataValidationColConfig, ITableOption, } from 'chat-list/types/api/sheet';
import api from './index';
import { isProd } from 'chat-list/utils';
import {
  initSheet, getEmail, getHeaderList, getRowColNum, setFormulaInRange, formatTable,
  initDataValidationAfterRow, getSheetDataInJson, getRangeA1Notation, getSheetDataInMarkdown,
  setSheetDataInJson, transposeTable, insertImage, showModalDialog
} from '../add-on/sheet'

class SheetServiceMock implements ISheetService {
  translateSheetByGpt: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet', style?: string) => void;
  updateApiLimit: () => Promise<string>;
  showModalDialog = showModalDialog;
  insertToSelectedCells: (value: string) => Promise<void>;
  insertToDocOrSheet: (value: string) => Promise<void>;
  insertTableToDocOrSheet: (value: string[][], options: ITableOption) => Promise<void>;
  sleep() {
    return new Promise((resolve) => {
      setTimeout(resolve, 2000);
    });
  }
  getEmail = getEmail;
  initSheet = initSheet;;
  formatTable = formatTable;
  getHeaderList = getHeaderList;
  AddChart: (type: string, title: string, xAxisTitle: string, yAxisTitle: string, yAxisTitles: string[]) => Promise<void> = () => void 0;
  initDataValidationAfterRow = initDataValidationAfterRow;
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
  setFormulaInRange = setFormulaInRange;
  transposeTable = transposeTable;
  getSheetDataInJson = getSheetDataInJson;
  setSheetDataInJson = setSheetDataInJson;
  getSheetDataInMarkdown = getSheetDataInMarkdown;
  editSheetByGpt: (input: string) => Promise<void> = () => void 0;
  insertImage = insertImage;
  saveUserProperty: (key: string, value: string) => Promise<void> = async () => {
    await this.sleep()
    return Promise.resolve();
  };
  getUserProperty: (key: string) => Promise<string> = () => void 0;
  getRowColNum = getRowColNum;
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
  getRangeA1Notation = getRangeA1Notation;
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