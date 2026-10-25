import { ISheetService } from 'chat-list/types/api/sheet';
import { getDocumentSession } from 'chat-list/utils/document-session';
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
} from '../add-on/sheet';

class EnterpriseSheetService implements ISheetService {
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

  getDocInfo = async (): Promise<{ id: string; name: string } | null> => {
    const session = getDocumentSession();
    if (session) {
      const id = `${session.projectId}:${session.filePath}`;
      return { id, name: session.fileName };
    }
    try {
      const ascInfo = (window as any).Asc?.plugin?.info;
      const name = ascInfo?.documentTitle || ascInfo?.documentName || '';
      const id = ascInfo?.documentId || '';
      if (!id && !name) return null;
      return { id: String(id), name };
    } catch {
      return null;
    }
  };
}

export default new EnterpriseSheetService();
