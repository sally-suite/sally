import { IChatBody, IChatResult, ICompletionsBody } from 'chat-list/types/chat';
import { IUserOrderState } from 'chat-list/types/license';
import { ISheetService, DataValidationColConfig, ITableOption, } from 'chat-list/types/api/sheet';
import api from './index';
import { isProd } from 'chat-list/utils';
import {
  initSheet, getEmail, getRowColNum, setFormula, formatTable,
  setDataValidationAfterRow, getValues, getRangeA1Notation,
  setValues, transposeTable, insertImage, showModalDialog, AddChart,
  insertText, insertTable
} from '../add-on/sheet'

import {
  getUserProperty, setUserProperty
} from '../add-on/user'

class SheetServiceMock implements ISheetService {
  showModalDialog = showModalDialog;
  sleep() {
    return new Promise((resolve) => {
      setTimeout(resolve, 2000);
    });
  }
  getEmail = getEmail;
  initSheet = initSheet;
  formatTable = formatTable;
  AddChart = AddChart;
  setDataValidationAfterRow = setDataValidationAfterRow;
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
  translateText: (text: string, sourceLanguage: string, targetLanguage: string) => Promise<string> = () => void 0;
  setFormula = setFormula;
  transposeTable = transposeTable;
  getValues = getValues;
  setValues = setValues;
  insertImage = insertImage;
  setUserProperty = setUserProperty;
  getUserProperty = getUserProperty;
  getRowColNum = getRowColNum;
  updateApiLimit: () => Promise<string>;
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
  insertText = insertText;
  insertTable = insertTable;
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