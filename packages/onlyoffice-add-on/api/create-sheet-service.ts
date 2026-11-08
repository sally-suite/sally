import { ISheetService } from 'chat-list/types/api/sheet';
import {
  initSheet,
  formatTable,
  AddChart,
  setDataValidationAfterRow,
  setFormula,
  transposeTable,
  getValues,
  setValues,
  insertImage,
  getRowColNum,
  getRangeA1Notation,
  showModalDialog,
  insertTable,
  appendRows,
  insertText,
  highlightRowsWithColor,
  clearHighlightRows,
  registSelectEvent,
  runScript,
  getSheetInfo,
  getValuesByRange,
  setValuesByRange,
  showSidePanel,
  getActiveRange,
  createPivotTable,
  createPivotChart,
  getPivotTables,
  createSlicer,
  copySheet,
  activeSheet,
} from '../src/sheet';

export type CreateOnlyOfficeSheetServiceOptions = {
  getDocInfo: () => Promise<{ id: string; name: string } | null>;
};

export function createOnlyOfficeSheetService(options: CreateOnlyOfficeSheetServiceOptions): ISheetService {
  const { getDocInfo } = options;
  class OnlyOfficeSheetService implements ISheetService {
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
    showModalDialog = showModalDialog;
    insertTable = insertTable;
    appendRows = appendRows;
    insertText = insertText;
    highlightRowsWithColor = highlightRowsWithColor;
    clearHighlightRows = clearHighlightRows;
    registSelectEvent = registSelectEvent;
    runScript = runScript;
    getSheetInfo = getSheetInfo;
    getValuesByRange = getValuesByRange;
    setValuesByRange = setValuesByRange;
    showSidePanel = showSidePanel;
    getActiveRange = getActiveRange;
    createPivotTable = createPivotTable;
    createPivotChart = createPivotChart;
    getPivotTables = getPivotTables;
    createSlicer = createSlicer;
    copySheet = copySheet;
    activeSheet = activeSheet;
    getDocInfo = getDocInfo;
  }
  return new OnlyOfficeSheetService();
}
