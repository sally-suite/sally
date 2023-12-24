import { IChatBody, IChatResult, ICompletionsBody } from 'chat-list/types/chat';
import { IUserOrderState } from 'chat-list/types/license';
import { ISheetService, DataValidationColConfig, ITableOption, } from 'chat-list/types/api/sheet';
import api from './index';
import { isProd } from 'chat-list/utils';
import {
  initSheet, getEmail, getRowColNum, setFormula, formatTable,
  setDataValidationAfterRow, getValues, getRangeA1Notation,
  setValues, transposeTable, insertImage, showModalDialog, AddChart,
  insertText, insertTable, appendRows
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
  initSheet = initSheet;
  formatTable = formatTable;
  AddChart = AddChart;
  setDataValidationAfterRow = setDataValidationAfterRow;

  translateText: (text: string, sourceLanguage: string, targetLanguage: string) => Promise<string> = () => void 0;
  setFormula = setFormula;
  transposeTable = transposeTable;
  getValues = getValues;
  setValues = setValues;
  insertImage = insertImage;
  setUserProperty = setUserProperty;
  getUserProperty = getUserProperty;
  getRowColNum = getRowColNum;
  getRangeA1Notation = getRangeA1Notation;
  insertText = insertText;
  insertTable = insertTable;

  appendRows = appendRows
}

export default new SheetServiceMock();