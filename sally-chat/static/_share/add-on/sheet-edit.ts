/**
 * 表格编辑（ONLYOFFICE Spreadsheet API）
 *
 * callCommand 约束见 sheet-read.ts 文件头；executeMethod / runScript 在插件上下文执行（见 doc-edit）。
 */
import {
  DataValidationColConfig,
  IAddChartOption,
  ITableOption,
} from 'chat-list/types/api/sheet';
import { runCommand, setScope } from './doc-utils';
import { runScript } from './doc-edit';
import { showSidePanel } from './doc-edit';

async function runSheetWrite(action: string, extra: Record<string, unknown> = {}): Promise<void> {
  setScope({ action, ...extra });
  const raw = await runCommand(function sheetWriteCommand() {
    const s = Asc.scope || {};
    const action = s.action;

    function resolveWorksheet(name: string) {
      if (name) {
        const ws = Api.GetSheet(name);
        if (!ws) throw new Error('Sheet not found: ' + name);
        return ws;
      }
      return Api.GetActiveSheet();
    }

    // 注意：ApiRange.GetResize 在部分 OnlyOffice 版本不存在，
    // 统一用 GetRangeByNumber(r1, c1, r2, c2) 构造等价范围。
    function resizeRange(ws: any, row: number, col: number, numRows: number, numCols: number) {
      return ws.GetRangeByNumber(row, col, row + numRows - 1, col + numCols - 1);
    }

    function writeCellValue(range: any, value: string) {
      const v = value == null ? '' : String(value);
      if (v.indexOf('eq:') === 0) {
        range.SetValue(v.slice(3));
        return;
      }
      range.SetValue(v);
    }

    function writeMatrix(range: any, values: string[][]) {
      const rows = values.length;
      const cols = rows > 0 ? values[0].length : 0;
      if (rows === 1 && cols === 1) {
        writeCellValue(range, values[0][0]);
        return;
      }
      range.SetValue(values);
    }

    try {
      if (action === 'setValuesByRange') {
        const ws = resolveWorksheet(s.sheetName || '');
        let range;
        if (typeof s.rowOrA1 === 'string') {
          range = ws.GetRange(s.rowOrA1);
        } else {
          range = resizeRange(ws, s.rowOrA1 - 1, s.column - 1, s.numRows, s.numCols);
        }
        writeMatrix(range, s.values || []);
        return JSON.stringify({ ok: true });
      }

      if (action === 'setValues') {
        const ws = resolveWorksheet(s.sheetName || '');
        const range = s.address ? ws.GetRange(s.address) : ws.GetSelection();
        writeMatrix(range, s.values || []);
        return JSON.stringify({ ok: true });
      }

      if (action === 'insertText') {
        const ws = Api.GetActiveSheet();
        writeCellValue(ws.GetActiveCell(), s.value || '');
        return JSON.stringify({ ok: true });
      }

      if (action === 'appendRows') {
        const ws = Api.GetActiveSheet();
        const used = ws.GetUsedRange();
        let nextRow = 0;
        if (used && typeof used.GetRow === 'function') {
          nextRow = used.GetRow() + (used.GetRows ? used.GetRows().GetCount() : 1);
        }
        const values = s.values || [];
        if (!values.length) return JSON.stringify({ ok: true });
        const target = resizeRange(ws, nextRow, 0, values.length, values[0].length);
        writeMatrix(target, values);
        return JSON.stringify({ ok: true });
      }

      if (action === 'insertTable') {
        const ws = Api.GetActiveSheet();
        const values = s.values || [];
        if (!values.length) return JSON.stringify({ ok: true });
        const cell = ws.GetActiveCell();
        const cellRow = typeof cell.GetRow === 'function' ? cell.GetRow() : 0;
        const cellCol = typeof cell.GetCol === 'function' ? cell.GetCol() : 0;
        const target = resizeRange(ws, cellRow, cellCol, values.length, values[0].length);
        writeMatrix(target, values);
        return JSON.stringify({ ok: true });
      }

      if (action === 'setFormula') {
        Api.GetActiveSheet().GetSelection().SetValue(s.formula || '');
        return JSON.stringify({ ok: true });
      }

      if (action === 'activeSheet') {
        const ws = Api.GetSheet(s.sheetName);
        if (ws) ws.SetActive();
        return JSON.stringify({ ok: true });
      }

      if (action === 'initSheet') {
        const name = s.name;
        if (name) {
          Api.AddSheet(name);
          Api.GetSheet(name).SetActive();
        }
        const titles = s.titles || [];
        if (titles.length) {
          const ws = Api.GetActiveSheet();
          const range = resizeRange(ws, 0, 0, 1, titles.length);
          range.SetValue([titles]);
        }
        return JSON.stringify({ ok: true });
      }

      if (action === 'transposeTable') {
        const ws = Api.GetActiveSheet();
        const range = ws.GetSelection();
        const rawVal = range.GetValue();
        let values = rawVal;
        if (!Array.isArray(values)) values = [[values]];
        if (!Array.isArray(values[0])) values = values.map(function (v: any) { return [v]; });
        const transposed = [];
        for (let c = 0; c < values[0].length; c++) {
          transposed[c] = [];
          for (let r = 0; r < values.length; r++) {
            transposed[c][r] = values[r][c] == null ? '' : String(values[r][c]);
          }
        }
        writeMatrix(range, transposed);
        return JSON.stringify({ ok: true });
      }

      if (action === 'highlightRows') {
        const ws = Api.GetActiveSheet();
        const rows = s.rows || [];
        const color = (s.color || '#FFFF00').replace('#', '');
        const r = parseInt(color.slice(0, 2), 16) || 255;
        const g = parseInt(color.slice(2, 4), 16) || 255;
        const b = parseInt(color.slice(4, 6), 16) || 0;
        const used = ws.GetUsedRange();
        let colCount = 1;
        if (used && used.GetCols) colCount = used.GetCols().GetCount();
        for (let i = 0; i < rows.length; i++) {
          const rowRange = resizeRange(ws, rows[i] - 1, 0, 1, colCount);
          rowRange.SetFillColor(Api.CreateColorFromRGB(r, g, b));
        }
        return JSON.stringify({ ok: true });
      }

      if (action === 'clearHighlightRows') {
        const ws = Api.GetActiveSheet();
        const used = ws.GetUsedRange();
        if (used) used.SetFillColor(Api.CreateColorFromRGB(255, 255, 255));
        return JSON.stringify({ ok: true });
      }

      return JSON.stringify({ error: 'unknown sheet write action: ' + action });
    } catch (e: any) {
      return JSON.stringify({ error: e && e.message ? e.message : String(e) });
    }
  });
  if (typeof raw === 'string') {
    const parsed = JSON.parse(raw);
    if (parsed && parsed.error) throw new Error(parsed.error);
  }
}

export const setValues = async (values: string[][], sheetName?: string, address?: string): Promise<void> => {
  await runSheetWrite('setValues', { values, sheetName, address });
};

export const setValuesByRange = async (
  values: string[][],
  rowOrA1Notation: number | string,
  column?: number,
  numRows?: number,
  numColumns?: number,
  sheetName?: string,
): Promise<void> => {
  await runSheetWrite('setValuesByRange', {
    values,
    rowOrA1: rowOrA1Notation,
    column,
    numRows,
    numCols: numColumns,
    sheetName,
  });
};

export const insertText = async (value: string): Promise<void> => {
  await runSheetWrite('insertText', { value });
};

export const insertTable = async (value: string[][] , _options?: ITableOption): Promise<void> => {
  await runSheetWrite('insertTable', { values: value });
};

export const appendRows = async (value: string[][]): Promise<void> => {
  await runSheetWrite('appendRows', { values: value });
};

export const setFormula = (formula: string): void => {
  void runSheetWrite('setFormula', { formula });
};

export const activeSheet = (sheetName: string): void => {
  void runSheetWrite('activeSheet', { sheetName });
};

export const initSheet = async (
  name?: string,
  titles?: string[],
  _options?: ITableOption,
): Promise<string> => {
  await runSheetWrite('initSheet', { name, titles });
  const info = await import('./sheet-read').then((m) => m.getSheetInfo());
  return info?.current || name || '';
};

export const formatTable = async (_options?: ITableOption, _sheetName?: string, _address?: string): Promise<void> => {
  // ONLYOFFICE 表格样式可通过 FormatAsTable / 区域填充实现，此处保留空实现供后续扩展
};

export const transposeTable = async (): Promise<void> => {
  await runSheetWrite('transposeTable');
};

export const highlightRowsWithColor = async (rows: number[], color: string): Promise<void> => {
  await runSheetWrite('highlightRows', { rows, color });
};

export const clearHighlightRows = async (): Promise<void> => {
  await runSheetWrite('clearHighlightRows');
};

export const insertImage = async (dataUrl: string, width?: number, height?: number): Promise<void> => {
  setScope({ dataUrl, width, height });
  await runCommand(function insertSheetImage() {
    const s = Asc.scope || {};
    const ws = Api.GetActiveSheet();
    const w = (s.width || 120) * 36000;
    const h = (s.height || 80) * 36000;
    ws.AddImage(s.dataUrl, w, h, 0, 0);
    return true;
  });
};

export const showModalDialog = async (): Promise<void> => {};

export { runScript, showSidePanel };

export const registSelectEvent = async (
  callback: (args: { address: string; values: string[][] }) => void,
): Promise<void> => {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const poll = async () => {
    try {
      const { getActiveRange } = await import('./sheet-read');
      const range = await getActiveRange();
      callback({ address: range.address, values: range.values as string[][] });
    } catch {
      // ignore
    }
  };
  const onFocus = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(poll, 200);
  };
  document.addEventListener('focusin', onFocus);
};

export const AddChart = async (_option: IAddChartOption): Promise<string> => '';

export const setDataValidationAfterRow = async (
  _row: number,
  _colConfigs: DataValidationColConfig[],
  _urls: string[],
  _sheetName?: string,
  _address?: string,
): Promise<void> => {};

export const createPivotTable = async (
  _param: {
    pivot_table_name?: string;
    source_range: string;
    rows?: number[];
    columns?: number[];
    values?: { title: string; column: number; summarize_by: string; show_as?: string }[];
    filters?: number[];
    target_sheet?: string;
    target_address?: string;
  },
): Promise<{ pivotTableName: string; values?: string[][]; address?: string }> => ({
  pivotTableName: '',
});

export const createPivotChart = async (): Promise<{ title: string; image?: string }> => ({ title: '' });

export const getPivotTables = async (): Promise<
  { pivotTableName: string; values?: string[][]; address?: string }[]
> => [];

export const createSlicer = async (): Promise<{ slicerName: string; position?: { left: number; top: number } }> => ({
  slicerName: '',
});

export const copySheet = (_sourceSheet: string, _targetSheet: string): string => '';
