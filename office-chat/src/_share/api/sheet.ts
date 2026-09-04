import { ISheetService, } from 'chat-list/types/api/sheet';
import {
  initSheet, getRowColNum, setFormula, formatTable,
  setDataValidationAfterRow, getValues, getRangeA1Notation,
  setValues, transposeTable, insertImage, showModalDialog, AddChart,
  insertText, insertTable, appendRows, highlightRowsWithColor, clearHighlightRows,
  registSelectEvent, getSheetInfo, runScript, getValuesByRange, setValuesByRange, getActiveRange, createPivotTable, copySheet, activeSheet,
  createPivotChart, getPivotTables, createSlicer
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
  appendRows = appendRows;
  highlightRowsWithColor = highlightRowsWithColor;
  clearHighlightRows = clearHighlightRows;
  registSelectEvent = registSelectEvent;
  runScript = runScript;
  // TODO
  getSheetInfo = getSheetInfo;
  getValuesByRange = getValuesByRange;
  setValuesByRange = setValuesByRange;
  showSidePanel: (name: string, type: string) => Promise<void>;
  getActiveRange = getActiveRange;
  createPivotTable = createPivotTable;
  createPivotChart = createPivotChart;
  getPivotTables = getPivotTables;
  copySheet = copySheet;
  activeSheet = activeSheet;
  createSlicer = createSlicer;

  // Office.js 没有稳定的文档 id，用 document.url 充当 id；拿不到返回 null。
  getDocInfo = async (): Promise<{ id: string; name: string } | null> => {
    try {
      const url = (window as any).Office?.context?.document?.url || '';
      if (!url) return null;
      let name = '';
      try {
        const last = decodeURIComponent(url.split('?')[0].split('/').pop() || '');
        if (last && last.includes('.')) name = last;
      } catch {
        // ignore decode errors
      }
      return { id: url, name };
    } catch {
      return null;
    }
  };
}

export default new SheetServiceMock();