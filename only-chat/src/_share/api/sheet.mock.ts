import { DataValidationColConfig, IAddChartOption, IRangeValue, ISheetInfo, ISheetService, ITableOption } from 'chat-list/types/api/sheet'

class SheetServiceMock implements ISheetService {
  initSheet = async (_name?: string, _titles?: string[], _options?: ITableOption): Promise<string> => {
    return '';
  };
  formatTable = async (_options?: ITableOption, _sheetName?: string, _address?: string): Promise<void> => {
    return;
  };
  AddChart = async (_option: IAddChartOption): Promise<string> => {
    return '';
  };
  setDataValidationAfterRow = async (_row: number, _colConfigs: DataValidationColConfig[], _urls: string[], _sheetName?: string, _address?: string): Promise<void> => {
    return;
  };
  setFormula = (_formula: string): void => { };
  transposeTable = async (): Promise<void> => {
    return;
  };
  getValues = async (_limit?: number, _sheetName?: string, _options?: { range: 'all' | 'default', includeFormulas?: boolean }): Promise<string> => {
    return '[]';
  };
  setValues = async (_values: string[][], _sheetName?: string, _address?: string): Promise<void> => {
    return;
  };
  insertImage = async (_dataUrl: string, _width?: number, _height?: number): Promise<void> => {
    return;
  };
  getRowColNum = async (_sheetName?: string, _rangeAddress?: string): Promise<{ row: number; col: number; rowNum: number, colNum: number }> => {
    return { row: 0, col: 0, rowNum: 0, colNum: 0 };
  };
  getRangeA1Notation = async (_sheetName?: string): Promise<string> => {
    return '';
  };
  showModalDialog = async (_file: string, _title: string, _width?: number, _height?: number, _callback?: (args: any) => void): Promise<void> => {
    return;
  };
  insertTable = async (_value: string[][], _options: ITableOption): Promise<void> => {
    return;
  };
  appendRows = async (_value: string[][]): Promise<void> => {
    return;
  };
  insertText = async (_value: string): Promise<void> => {
    return;
  };
  highlightRowsWithColor = async (_rows: number[], _color: string): Promise<void> => {
    return;
  };
  clearHighlightRows = async (): Promise<void> => {
    return;
  };
  registSelectEvent?: (_callback: (args: { address: string, values: string[][] }) => void) => Promise<void> = async () => {
    return;
  };
  runScript = async (_code: string, _language?: string): Promise<any> => {
    return;
  };
  getSheetInfo = async (): Promise<ISheetInfo> => {
    return {
      current: '',
      sheets: [],
    };
  };
  getValuesByRange = async (_rowOrA1Notation: number | string, _column?: number, _numRows?: number, _numColumns?: number, _sheetName?: string, _includeFormulas?: boolean): Promise<string> => {
    return '[]';
  };
  setValuesByRange = async (_values: string[][], _rowOrA1Notation: number | string, _column?: number, _numRows?: number, _numColumns?: number, _sheetName?: string): Promise<void> => {
    return;
  };
  showSidePanel = async (_name: string, _type: string): Promise<void> => {
    return;
  };
  getActiveRange = async (): Promise<IRangeValue> => {
    return {
      address: '',
      row: 0,
      col: 0,
      rowNum: 0,
      colNum: 0,
      values: [],
    };
  };
  createPivotTable = async (_param: {
    pivot_table_name?: string,
    source_range: string,
    rows?: number[],
    columns?: number[],
    values?: { title: string, column: number, summarize_by: string, show_as?: string }[],
    filters?: number[],
    target_sheet?: string,
    target_address?: string
  }): Promise<{ pivotTableName: string, values?: string[][], address?: string }> => {
    return { pivotTableName: '' };
  };
  createPivotChart = async (_param: {
    pivot_table_name?: string,
    pivot_sheet_name?: string,
    target_sheet?: string,
    target_address?: string,
    chart_name?: string,
    chart_type?: string,
    width?: number,
    height?: number,
  }): Promise<{ title: string, image?: string }> => {
    return { title: '' };
  };
  getPivotTables = async (_param: { sheetName?: string; }): Promise<{ pivotTableName: string, values?: string[][], address?: string }[]> => {
    return [];
  };
  createSlicer = async (_param: {
    pivotTableName: string,
    pivotSheetName: string,
    fieldName: string,
    slicerName?: string,
    layout?: 'horizontal' | 'vertical',
    position?: { left?: number, top?: number },
    targetSheetName?: string,
  }): Promise<{ slicerName: string, position?: { left: number, top: number } }> => {
    return { slicerName: '' };
  };
  copySheet = (_sourceSheet: string, _targetSheet: string): string => {
    return '';
  };
  activeSheet = (_sheetName: string, _dataRange?: string): void => { };
}
export default new SheetServiceMock();