/**
 * 表格读取（ONLYOFFICE Spreadsheet API）
 *
 * callCommand 约束（与 doc-read / doc-edit 一致）：
 * - 传给 runCommand 的函数会被 toString 后放进编辑器隔离上下文执行，不能 import、不能闭包引用插件侧变量。
 * - 入参只通过 setScope → Asc.scope；出参只返回可 JSON 序列化的字符串（或基本类型）。
 * - 命令函数体内只能使用全局 Api、Asc.scope，以及写在同一函数体内的 function 声明。
 * - JSON.parse、业务类型转换在插件侧（本文件 runSheet 的 await 之后）完成。
 */
import { IRangeValue, ISheetInfo } from 'chat-list/types/api/sheet';
import { runCommand, setScope } from './doc-utils';

async function runSheet<T>(action: string, extra: Record<string, unknown> = {}): Promise<T> {
  setScope({ action, ...extra });
  const startedAt = Date.now();
  const raw = await runCommand(function sheetReadCommand() {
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

    function normalizeMatrix(values: any) {
      if (!values) return [[]];
      if (!Array.isArray(values)) return [[values]];
      if (!values.length) return [[]];
      if (!Array.isArray(values[0])) return values.map(function (v: any) { return [v]; });
      return values;
    }

    function matrixToStrings(matrix: any[][]) {
      return matrix.map(function (row) {
        return row.map(function (cell) {
          if (cell === null || cell === undefined) return '';
          return String(cell);
        });
      });
    }

    // 注意：ApiRange.GetResize 在部分 OnlyOffice 版本不存在，
    // 统一用 GetRangeByNumber(r1, c1, r2, c2) 构造等价范围。
    function resizeRange(ws: any, row: number, col: number, numRows: number, numCols: number) {
      return ws.GetRangeByNumber(row, col, row + numRows - 1, col + numCols - 1);
    }

    function readRangeValues(range: any, includeFormulas: boolean) {
      const rawVal = range.GetValue();
      const matrix = normalizeMatrix(rawVal);
      const out = matrixToStrings(matrix);
      if (!includeFormulas) return out;
      let formulas = range.GetFormula();
      if (typeof formulas === 'string') formulas = [[formulas]];
      if (!Array.isArray(formulas)) return out;
      for (let r = 0; r < out.length; r++) {
        for (let c = 0; c < (out[r] || []).length; c++) {
          const f = formulas[r] && formulas[r][c];
          if (typeof f === 'string' && f.indexOf('=') === 0) {
            out[r][c] = 'eq:' + f;
          }
        }
      }
      return out;
    }

    function rangeMeta(range: any) {
      const addr = range.GetAddress(true, true, 'xlA1', false) || '';
      let rowCount = 1;
      let colCount = 1;
      try {
        if (range.GetRows) rowCount = range.GetRows().GetCount();
        else if (range.Rows && range.Rows.Count) rowCount = range.Rows.Count;
      } catch (e) { /* ignore */ }
      try {
        if (range.GetCols) colCount = range.GetCols().GetCount();
        else if (range.Cols && range.Cols.Count) colCount = range.Cols.Count;
      } catch (e) { /* ignore */ }
      let row = 0;
      let col = 0;
      try {
        if (typeof range.GetRow === 'function') row = range.GetRow();
        if (typeof range.GetCol === 'function') col = range.GetCol();
      } catch (e) { /* ignore */ }
      return {
        address: addr,
        row: row + 1,
        col: col + 1,
        rowNum: rowCount,
        colNum: colCount,
      };
    }

    try {
      if (action === 'getValues') {
        const ws = resolveWorksheet(s.sheetName || '');
        let range = ws.GetSelection();
        const meta = rangeMeta(range);
        if (s.options && s.options.range === 'all') {
          range = ws.GetUsedRange();
        } else if (meta.rowNum <= 1 && meta.colNum <= 1) {
          range = ws.GetUsedRange();
        }
        if (!range) return JSON.stringify([]);
        let values = readRangeValues(range, !!(s.options && s.options.includeFormulas));
        const limit = s.limit || 0;
        if (limit > 0) values = values.slice(0, limit);
        return JSON.stringify(values);
      }

      if (action === 'getValuesByRange') {
        const ws = resolveWorksheet(s.sheetName || '');
        let range;
        if (typeof s.rowOrA1 === 'string') {
          range = ws.GetRange(s.rowOrA1);
        } else {
          range = resizeRange(ws, s.rowOrA1 - 1, s.column - 1, s.numRows, s.numColumns);
        }
        return JSON.stringify(readRangeValues(range, !!s.includeFormulas));
      }

      if (action === 'getActiveRange') {
        const ws = Api.GetActiveSheet();
        const range = ws.GetSelection();
        const meta = rangeMeta(range);
        const values = readRangeValues(range, false);
        return JSON.stringify({
          sheetName: ws.GetName(),
          address: meta.address,
          row: meta.row,
          col: meta.col,
          rowNum: meta.rowNum,
          colNum: meta.colNum,
          values,
        });
      }

      if (action === 'getRangeA1Notation') {
        const ws = resolveWorksheet(s.sheetName || '');
        // 语义与 Office.js 版（getSelectedRange）一致：返回当前选中区域的地址。
        // 选区为单格时回退到已用区域，保持"未框选数据时用整表范围"的旧行为
        //（与本文件 getRowColNum 的处理约定一致）。
        // 返回 "Sheet1!A1:B2" 形式（sheet 前缀 + "!" 分隔），名称含空格等
        // 特殊字符时按 Excel 惯例加单引号：'My Sheet'!A1:B2。
        let addr = '';
        try {
          const sel = ws.GetSelection();
          const selAddr = sel ? sel.GetAddress(true, true, 'xlA1', false) : '';
          const selMeta = sel ? rangeMeta(sel) : null;
          if (selAddr && selMeta && (selMeta.rowNum > 1 || selMeta.colNum > 1)) {
            addr = selAddr;
          }
        } catch {
          // 取不到选区时走回退
        }
        if (!addr) {
          const used = ws.GetUsedRange();
          addr = (used ? used.GetAddress(true, true, 'xlA1', false) : '') || 'A1';
        }
        const name = String(ws.GetName() || '');
        const needsQuote = /[^A-Za-z0-9_\u4e00-\u9fa5]/.test(name);
        const prefix = needsQuote ? "'" + name.replace(/'/g, "''") + "'!" : name + '!';
        return JSON.stringify(prefix + addr);
      }

      if (action === 'getRowColNum') {
        const ws = resolveWorksheet(s.sheetName || '');
        let range;
        if (s.rangeAddress) {
          range = ws.GetRange(s.rangeAddress);
        } else {
          range = ws.GetSelection();
          const meta = rangeMeta(range);
          if (meta.rowNum <= 1 && meta.colNum <= 1) {
            range = ws.GetUsedRange();
          }
        }
        return JSON.stringify(rangeMeta(range));
      }

      if (action === 'getSheetInfo') {
        const workbook = Api.GetActiveWorkbook();
        const sheets = workbook.GetSheets();
        const active = Api.GetActiveSheet();
        const current = active.GetName();
        const names = [];
        for (let i = 0; i < sheets.length; i++) {
          names.push(sheets[i].GetName());
        }
        const sel = active.GetSelection();
        const selAddr = sel ? sel.GetAddress(true, true, 'xlA1', false) : 'A1';
        const sheetInfo = [];
        for (let i = 0; i < sheets.length; i++) {
          const sh = sheets[i];
          const used = sh.GetUsedRange();
          if (!used) continue;
          const meta = rangeMeta(used);
          if (!meta.rowNum || !meta.colNum) continue;
          const sampleRows = Math.min(meta.rowNum, 10);
          const sampleRange = resizeRange(sh, 0, 0, sampleRows, meta.colNum);
          const sample = readRangeValues(sampleRange, false);
          sheetInfo.push({
            sheetName: sh.GetName(),
            first10Rows: JSON.stringify(sample),
            address: meta.address,
            rowCount: meta.rowNum,
            columnCount: meta.colNum,
            description: '',
          });
        }
        return JSON.stringify({
          current,
          sheets: names,
          activeRange: selAddr,
          sheetInfo,
        });
      }

      if (action === 'getCurrentSheetName') {
        return JSON.stringify(Api.GetActiveSheet().GetName());
      }

      return JSON.stringify({ error: 'unknown sheet read action: ' + action });
    } catch (e: any) {
      console.warn(`[sheet-read] ${action} sandbox error:`, e && e.message ? e.message : e);
      return JSON.stringify({ error: e && e.message ? e.message : String(e) });
    }
  });
  console.debug(`[sheet-read] ${action} took ${Date.now() - startedAt}ms, raw:`, raw);
  if (raw == null) {
    throw new Error(`[sheet-read] ${action}: 编辑器返回空结果（callCommand 出错或未回调）`);
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.error) throw new Error(parsed.error);
      return parsed as T;
    } catch (e) {
      if (e instanceof Error && e.message) throw e;
      return raw as T;
    }
  }
  return raw as T;
}

export const getValues = async (
  limit?: number,
  sheetName = '',
  options: { range: 'default' | 'all'; includeFormulas?: boolean } = { range: 'default' },
): Promise<string> => {
  const values = await runSheet<string[][]>('getValues', { limit, sheetName, options });
  return JSON.stringify(values);
};

export const getValuesByRange = async (
  rowOrA1Notation: number | string,
  column?: number,
  numRows?: number,
  numColumns?: number,
  sheetName?: string,
  includeFormulas?: boolean,
): Promise<string> => {
  const values = await runSheet<string[][]>('getValuesByRange', {
    rowOrA1: rowOrA1Notation,
    column,
    numRows,
    numColumns,
    sheetName,
    includeFormulas,
  });
  return JSON.stringify(values);
};

export const getActiveRange = async (): Promise<IRangeValue> => {
  return runSheet<IRangeValue>('getActiveRange');
};

export const getRangeA1Notation = async (sheetName?: string): Promise<string> => {
  return runSheet<string>('getRangeA1Notation', { sheetName });
};

export const getRowColNum = async (
  sheetName?: string,
  rangeAddress?: string,
): Promise<{ row: number; col: number; rowNum: number; colNum: number }> => {
  return runSheet('getRowColNum', { sheetName, rangeAddress });
};

export const getCurrentSheetName = async (): Promise<string> => {
  return runSheet<string>('getCurrentSheetName');
};

export const getSheetInfo = async (): Promise<ISheetInfo> => {
  return runSheet<ISheetInfo>('getSheetInfo');
};
