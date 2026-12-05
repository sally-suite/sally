/**
 * 表格 API 门面（ONLYOFFICE）
 */
export {
  getValues,
  getValuesByRange,
  getActiveRange,
  getRangeA1Notation,
  getRowColNum,
  getSheetInfo,
} from './sheet-read';

export {
  setValues,
  setValuesByRange,
  insertText,
  insertTable,
  appendRows,
  setFormula,
  activeSheet,
  initSheet,
  formatTable,
  transposeTable,
  highlightRowsWithColor,
  clearHighlightRows,
  insertImage,
  showModalDialog,
  runScript,
  showSidePanel,
  registSelectEvent,
  AddChart,
  setDataValidationAfterRow,
  createPivotTable,
  createPivotChart,
  getPivotTables,
  createSlicer,
  copySheet,
} from './sheet-edit';
