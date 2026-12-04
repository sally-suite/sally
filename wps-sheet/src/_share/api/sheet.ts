import { ISheetService, } from 'chat-list/types/api/sheet';
import {
  initSheet, getRowColNum, setFormula, formatTable,
  setDataValidationAfterRow, getValues, getRangeA1Notation,
  setValues, transposeTable, insertImage, showModalDialog, AddChart,
  insertText, insertTable, appendRows, highlightRowsWithColor, clearHighlightRows,
  registSelectEvent, getSheetInfo, runScript, getValuesByRange, setValuesByRange, getActiveRange, createPivotTable, copySheet, activeSheet,
  createPivotChart,
  getPivotTables,createSlicer
} from '../add-on/sheet'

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
  setFormula = setFormula;
  transposeTable = transposeTable;
  getValues = getValues;
  setValues = setValues;
  insertImage = insertImage;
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
  createPivotTable = createPivotTable
  copySheet = copySheet;
  activeSheet = activeSheet;
  createPivotChart = createPivotChart;
  getPivotTables = getPivotTables;
  createSlicer = createSlicer;

  // WPS：FullName（本地路径或云端地址）作为 id，Name 作为展示名。
  getDocInfo = async (): Promise<{ id: string; name: string } | null> => {
    try {
      const wb = (window as any).Application?.ActiveWorkbook;
      if (!wb) return null;
      const name = wb.Name || '';
      const id = wb.FullName || name;
      if (!id) return null;
      return { id, name };
    } catch {
      return null;
    }
  };
}

export default new SheetServiceMock();