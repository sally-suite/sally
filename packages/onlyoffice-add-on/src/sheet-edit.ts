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
import { getActiveRange } from './sheet-read';

async function runSheetWrite(action: string, extra: Record<string, unknown> = {}): Promise<any> {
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

    // "A1" -> { row: 0, col: 0 }（0 基），用于确定选区左上角
    function a1ToRowCol(ref: string) {
      const m = /^\$?([A-Za-z]+)\$?(\d+)$/.exec(ref || '');
      if (!m) return null;
      let col = 0;
      for (let i = 0; i < m[1].length; i++) {
        col = col * 26 + (m[1].toUpperCase().charCodeAt(i) - 64);
      }
      return { row: parseInt(m[2], 10) - 1, col: col - 1 };
    }

    function selectionTopLeft(ws: any) {
      let sel = null;
      try { sel = ws.GetSelection ? ws.GetSelection() : ws.GetActiveCell(); } catch (e) { sel = null; }
      if (!sel) return { row: 0, col: 0 };
      // 优先解析 A1 地址（最可靠），如 "B3:F8" / "$B$3:$F$8" -> 左上角 B3
      let addr = '';
      try { addr = typeof sel.GetAddress === 'function' ? (sel.GetAddress(true, true, 'xlA1', false) || '') : ''; } catch (e) { addr = ''; }
      if (addr) {
        const first = addr.split(':')[0];
        const rc = a1ToRowCol(first);
        if (rc) return rc;
      }
      // 回退：GetRow/GetCol（0 基）
      const row = typeof sel.GetRow === 'function' ? sel.GetRow() : 0;
      const col = typeof sel.GetCol === 'function' ? sel.GetCol() : 0;
      return { row, col };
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
        if (!values.length || !values[0] || !values[0].length) return JSON.stringify({ ok: true });
        // 用选区左上角作为插入起点：
        // GetActiveCell 在选区中是右下角单元格，会导致整体偏移一格；
        // 通过解析选区 A1 地址确定左上角，比 GetRow/GetCol 更可靠。
        const start = selectionTopLeft(ws);
        // 逐格写入，避免部分版本 SetValue 对二维数组不展开、只写入第一个元素的问题
        for (let r = 0; r < values.length; r++) {
          const row = values[r] || [];
          for (let c = 0; c < row.length; c++) {
            const cellRange = ws.GetRangeByNumber(start.row + r, start.col + c, start.row + r, start.col + c);
            writeCellValue(cellRange, row[c]);
          }
        }
        return JSON.stringify({ ok: true });
      }

      if (action === 'setFormula') {
        Api.GetActiveSheet().GetSelection().SetValue(s.formula || '');
        return JSON.stringify({ ok: true });
      }

      if (action === 'activeSheet') {
        const ws = s.sheetName ? Api.GetSheet(s.sheetName) : Api.GetActiveSheet();
        if (!ws) throw new Error('Sheet not found: ' + s.sheetName);
        ws.SetActive();
        // 定位/聚焦到指定单元格或区域，如 "F17" / "F17:G20"
        const address = (s.address || '').trim();
        if (address) {
          try {
            const range = ws.GetRange(address);
            if (range) range.Select();
          } catch (e) {
            console.log('activeSheet select range failed', address, e);
          }
        }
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
          // 注意：Spreadsheet API 没有 CreateColorFromRGB，必须用 Api.RGB，
          // 否则 SetFillColor 收到无效颜色对象，单元格会被渲染成红色背景
          rowRange.SetFillColor(Api.RGB(r, g, b));
        }
        return JSON.stringify({ ok: true });
      }

      if (action === 'clearHighlightRows') {
        const ws = Api.GetActiveSheet();
        const used = ws.GetUsedRange();
        if (used) used.SetFillColor(Api.RGB(255, 255, 255));
        return JSON.stringify({ ok: true });
      }

      if (action === 'createPivotTable') {
        const p = s.param || {};
        const srcRef = String(p.source_range || '');
        if (!srcRef) throw new Error('source_range is required');

        // 解析 source_range："Sheet1!A1:D10" / "'My Sheet'!A1:D10" / "A1:D10"
        let srcSheetName = '';
        let srcAddr = srcRef;
        const bang = srcRef.indexOf('!');
        if (bang > -1) {
          srcSheetName = srcRef.slice(0, bang).replace(/'/g, '');
          srcAddr = srcRef.slice(bang + 1);
        }
        const srcWs = srcSheetName && Api.GetSheet(srcSheetName) ? Api.GetSheet(srcSheetName) : Api.GetActiveSheet();
        const srcRange = srcWs.GetRange(srcAddr);
        if (!srcRange) throw new Error('Invalid source_range: ' + srcRef);

        // "A1:D10" -> "$A$1:$D$10"，配合带引号表名构造完整引用（InsertPivot 需要）
        const absAddr = srcAddr.replace(/([A-Za-z]+)(\d+)/g, '$$$1$$$2');
        const fullDataRef = "'" + srcWs.GetName() + "'!" + absAddr;

        // 读源数据（含表头），用于字段名和静态回退计算
        const rawSrc = srcRange.GetValue();
        const srcValues = Array.isArray(rawSrc) && Array.isArray(rawSrc[0]) ? rawSrc : [[rawSrc]];
        const headers = srcValues[0] || [];

        const rowsIdx = p.rows || [];
        const colsIdx = p.columns || [];
        const valDefs = p.values || [];

        function fieldValueTitle(v: any) {
          return v && v.title ? String(v.title) : String(headers[v.column] || ('值' + (v.column + 1)));
        }

        function resolveTarget() {
          if (p.target_sheet) {
            let t = Api.GetSheet(p.target_sheet);
            if (!t) t = Api.AddSheet(p.target_sheet);
            return t;
          }
          return null;
        }

        function targetAddressFor(ws2: any) {
          if (p.target_address) return String(p.target_address);
          const used = ws2.GetUsedRange();
          if (used && used.GetRow && used.GetRows) {
            const next = used.GetRow() + used.GetRows().GetCount() + 1;
            return 'A' + next;
          }
          return 'A1';
        }

        // 静态回退：旧版 OnlyOffice 无透视 API 时，计算聚合交叉表并直接写单元格
        function staticPivot(values: any[], rIdx: number[], cIdx: number[], vDefs: any[]) {
          function toNum(v: any) {
            const n = parseFloat(v);
            return isNaN(n) ? 0 : n;
          }
          const rowKeys: string[] = [];
          const colKeys: string[] = [];
          const buckets: any = {};
          for (let r = 1; r < values.length; r++) {
            const row = values[r] || [];
            const rk = rIdx.map(function (i: number) { return String(row[i] == null ? '' : row[i]); }).join('\u0001');
            const ck = cIdx.map(function (i: number) { return String(row[i] == null ? '' : row[i]); }).join('\u0001');
            if (rowKeys.indexOf(rk) < 0) rowKeys.push(rk);
            if (colKeys.indexOf(ck) < 0) colKeys.push(ck);
            for (let vi = 0; vi < vDefs.length; vi++) {
              const bkey = rk + '\u0002' + ck + '\u0002' + vi;
              const v = toNum(row[vDefs[vi].column]);
              const b = buckets[bkey] || (buckets[bkey] = { sum: 0, count: 0, min: null, max: null });
              b.sum += v;
              b.count++;
              if (b.min === null || v < b.min) b.min = v;
              if (b.max === null || v > b.max) b.max = v;
            }
          }
          function aggVal(b: any, by: any) {
            if (!b) return '';
            const f = String(by || 'sum');
            if (f === 'count') return b.count;
            if (f === 'avg') return b.count ? Math.round((b.sum / b.count) * 100) / 100 : '';
            if (f === 'max') return b.max;
            if (f === 'min') return b.min;
            return Math.round(b.sum * 100) / 100;
          }
          const header = rIdx.map(function (i: number) { return String(headers[i] == null ? '' : headers[i]); });
          const result: any[] = [header];
          if (!cIdx.length) {
            for (let vi = 0; vi < vDefs.length; vi++) header.push(fieldValueTitle(vDefs[vi]));
            for (let i = 0; i < rowKeys.length; i++) {
              const rk = rowKeys[i];
              const line: any[] = rk.split('\u0001');
              for (let vi = 0; vi < vDefs.length; vi++) {
                line.push(aggVal(buckets[rk + '\u0002\u0002' + vi], vDefs[vi].summarize_by));
              }
              result.push(line);
            }
          } else {
            for (let ci = 0; ci < colKeys.length; ci++) {
              for (let vi = 0; vi < vDefs.length; vi++) {
                header.push(colKeys[ci].replace(/\u0001/g, '/') + ' ' + fieldValueTitle(vDefs[vi]));
              }
            }
            for (let i = 0; i < rowKeys.length; i++) {
              const rk = rowKeys[i];
              const line: any[] = rk.split('\u0001');
              for (let ci = 0; ci < colKeys.length; ci++) {
                for (let vi = 0; vi < vDefs.length; vi++) {
                  line.push(aggVal(buckets[rk + '\u0002' + colKeys[ci] + '\u0002' + vi], vDefs[vi].summarize_by));
                }
              }
              result.push(line);
            }
          }
          return result;
        }

        // 原生透视 API 路径（新版 OnlyOffice：InsertPivotNewWorksheet / InsertPivotExistingWorksheet）
        try {
          const hasPivotApi = Api.InsertPivotNewWorksheet || Api.InsertPivotExistingWorksheet;
          if (hasPivotApi) {
            const dataRef = Api.GetRange ? Api.GetRange(fullDataRef) : null;
            if (!dataRef) throw new Error('Api.GetRange not available for ' + fullDataRef);
            let pt: any = null;
            let targetAddr = '';
            if (p.target_sheet || p.target_address) {
              const targetWs = resolveTarget() || Api.GetActiveSheet();
              targetAddr = targetAddressFor(targetWs);
              pt = Api.InsertPivotExistingWorksheet(dataRef, targetWs.GetRange(targetAddr), true);
            } else {
              pt = Api.InsertPivotNewWorksheet(dataRef);
            }
            if (pt) {
              if (p.pivot_table_name && pt.SetName) pt.SetName(p.pivot_table_name);
              for (let i = 0; i < rowsIdx.length; i++) {
                const name = String(headers[rowsIdx[i]] || '');
                if (name && pt.MoveField) pt.MoveField(name, 'Rows');
              }
              for (let i = 0; i < colsIdx.length; i++) {
                const name = String(headers[colsIdx[i]] || '');
                if (name && pt.MoveField) pt.MoveField(name, 'Columns');
              }
              for (let i = 0; i < valDefs.length; i++) {
                const v = valDefs[i];
                const fieldName = String(headers[v.column] || '');
                if (!fieldName || !pt.AddDataField) continue;
                const df = pt.AddDataField(fieldName);
                if (df && df.SetName && v.title) df.SetName(v.title);
              }
              let outValues: any;
              try {
                const body = pt.GetDataBodyRange ? pt.GetDataBodyRange() : null;
                if (body) {
                  const v = body.GetValue();
                  outValues = Array.isArray(v) && Array.isArray(v[0]) ? v : [[v]];
                }
              } catch (e2) {
                outValues = undefined;
              }
              const name = pt.GetName ? pt.GetName() : (p.pivot_table_name || '');
              return JSON.stringify({ pivotTableName: name, address: targetAddr, values: outValues });
            }
          }
        } catch (e) {
          // 原生路径失败（版本不支持/参数不被接受）时回退静态计算
          console.log('native pivot api failed, fallback to static', e && e.message ? e.message : e);
        }

        const matrix = staticPivot(srcValues, rowsIdx, colsIdx, valDefs);
        const ws2 = resolveTarget() || srcWs;
        const addr = targetAddressFor(ws2);
        writeMatrix(ws2.GetRange(addr), matrix);
        return JSON.stringify({ pivotTableName: p.pivot_table_name || '', address: addr, values: matrix });
      }

      if (action === 'createPivotChart') {
        const p = s.param || {};
        const chartWs = p.target_sheet ? resolveWorksheet(p.target_sheet) : Api.GetActiveSheet();
        const srcWsName = String(p.pivot_sheet_name || p.target_sheet || '');

        // 图表数据源：优先取已命名透视表的范围，否则取指定表的已用区域
        let dataRangeStr = '';
        try {
          if (p.pivot_table_name && Api.GetPivotByName) {
            const pt = Api.GetPivotByName(p.pivot_table_name);
            if (pt) {
              const tr = pt.GetTableRange2 ? pt.GetTableRange2() : null;
              if (tr && tr.GetAddress) {
                const parent = pt.GetParent ? pt.GetParent() : chartWs;
                const nm = parent && parent.GetName ? parent.GetName() : (srcWsName || Api.GetActiveSheet().GetName());
                dataRangeStr = "'" + nm + "'!" + tr.GetAddress(true, true, 'xlA1', false);
              }
            }
          }
        } catch (e) {
          dataRangeStr = '';
        }
        if (!dataRangeStr) {
          const baseWs = srcWsName && Api.GetSheet(srcWsName) ? Api.GetSheet(srcWsName) : chartWs;
          const used = baseWs.GetUsedRange();
          const addr = used && used.GetAddress ? used.GetAddress(true, true, 'xlA1', false) : 'A1';
          dataRangeStr = "'" + (baseWs.GetName() || 'Sheet1') + "'!" + addr;
        }

        // chart_type 别名映射到 OnlyOffice ChartType
        const typeMap: any = {
          column: 'bar',
          columnclustered: 'bar',
          barclustered: 'bar',
          line: 'line',
          bar: 'bar',
          pie: 'pie',
          area: 'area',
          scatter: 'scatter',
          doughnut: 'doughnut',
        };
        const t = String(p.chart_type || 'column').toLowerCase();
        const chartType = typeMap[t] || String(p.chart_type || 'bar');

        // 宽高单位为 px -> EMU（1px = 9525 EMU）
        const widthEmu = Math.round((p.width || 480) * 9525);
        const heightEmu = Math.round((p.height || 300) * 9525);

        // 位置：target_address 左上角；未指定时放到已用区域下方
        let fromCol = 0;
        let fromRow = 0;
        const m = /^(\$?)([A-Za-z]+)(\$?)(\d+)/.exec(String(p.target_address || ''));
        if (m) {
          const rc = a1ToRowCol(m[2] + m[4]);
          if (rc) {
            fromCol = rc.col;
            fromRow = rc.row;
          }
        } else {
          const used = chartWs.GetUsedRange();
          if (used && used.GetRow && used.GetRows) {
            fromRow = used.GetRow() + used.GetRows().GetCount() + 1;
          }
        }

        const chart = chartWs.AddChart(dataRangeStr, false, chartType, 2, widthEmu, heightEmu, fromCol, 0, fromRow, 0);
        if (p.chart_name && chart && chart.SetTitle) chart.SetTitle(p.chart_name, 20);
        let title = p.chart_name || '';
        if (!title && chart && chart.GetTitle) {
          try { title = chart.GetTitle() || ''; } catch (e2) { title = ''; }
        }
        return JSON.stringify({ title: title, image: undefined });
      }

      if (action === 'getPivotTables') {
        const p = s.param || {};
        // 收集所有 sheet 的透视表：优先用 sheet 级 GetAllPivotTables，
        // 回退到工作簿级 Api.GetAllPivotTables，按 parent sheet 归属。
        const wantedSheet = String(p.sheetName || '');
        const result: any[] = [];
        const seen: any[] = [];
        function pushPt(pt: any, fallbackWs: any) {
          if (!pt) return;
          // 注意：不能用对象做去重表键（会字符串化成 '[object Object]'，
          // 导致第二个透视表被误判为重复），这里用数组 indexOf。
          if (seen.indexOf(pt) >= 0) return;
          seen.push(pt);
          const name = pt.GetName ? pt.GetName() : '';
          const parent = pt.GetParent ? pt.GetParent() : fallbackWs;
          let address = '';
          let values: any;
          try {
            const tr = pt.GetTableRange2 ? pt.GetTableRange2() : null;
            if (tr && tr.GetAddress) {
              address = tr.GetAddress(true, true, 'xlA1', false);
              const v = tr.GetValue();
              values = Array.isArray(v) && Array.isArray(v[0]) ? v : [[v]];
            }
          } catch (e) {
            address = '';
          }
          result.push({
            pivotTableName: name || '',
            values: values,
            address: address,
            sheetName: parent && parent.GetName ? parent.GetName() : '',
          });
        }
        try {
          function sheetPivots(ws: any) {
            // 优先方法 GetAllPivotTables，旧版回退到 PivotTables 属性数组
            try {
              if (ws.GetAllPivotTables) return ws.GetAllPivotTables() || [];
            } catch (e) {
              // 忽略单表错误，继续其他来源
            }
            try {
              if (ws.PivotTables && ws.PivotTables.length) return ws.PivotTables;
            } catch (e2) {
              // ignore
            }
            return [];
          }
          if (wantedSheet) {
            const ws = resolveWorksheet(wantedSheet);
            const list = sheetPivots(ws);
            for (let i = 0; i < list.length; i++) pushPt(list[i], ws);
          } else {
            const sheets = Api.GetSheets ? Api.GetSheets() : [];
            if (!sheets.length && Api.GetAllPivotTables) {
              const all = Api.GetAllPivotTables() || [];
              for (let i = 0; i < all.length; i++) pushPt(all[i], null);
            }
            for (let i = 0; i < sheets.length; i++) {
              const ws = sheets[i];
              // 单个 sheet 的枚举失败不能中断整个扫描
              try {
                const list = sheetPivots(ws);
                for (let j = 0; j < list.length; j++) pushPt(list[j], ws);
              } catch (e3) {
                // ignore
              }
            }
          }
        } catch (e) {
          // 透视 API 不可用时返回已收集结果（可能为空）
        }
        return JSON.stringify(result);
      }

      return JSON.stringify({ error: 'unknown sheet write action: ' + action });
    } catch (e: any) {
      return JSON.stringify({ error: e && e.message ? e.message : String(e) });
    }
  });
  if (typeof raw === 'string') {
    const parsed = JSON.parse(raw);
    if (parsed && parsed.error) throw new Error(parsed.error);
    return parsed;
  }
  return raw;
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

export const insertTable = async (value: string[][], _options?: ITableOption): Promise<void> => {
  await runSheetWrite('insertTable', { values: value });
};

export const appendRows = async (value: string[][]): Promise<void> => {
  await runSheetWrite('appendRows', { values: value });
};

export const setFormula = (formula: string): void => {
  void runSheetWrite('setFormula', { formula });
};

export const activeSheet = (sheetName: string, address?: string): void => {
  void runSheetWrite('activeSheet', { sheetName, address });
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

export const showModalDialog = async (): Promise<void> => { };

export { runScript, showSidePanel };

export const registSelectEvent = (
  callback: (args: { address: string; sheetName?: string; values: string[][] }) => void,
): (() => void) => {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const poll = async () => {
    try {

      const range = await getActiveRange();
      let sheetName: string | undefined;
      try {
        sheetName = await import('./sheet-read').then((m) => m.getCurrentSheetName());
      } catch {
        sheetName = undefined;
      }
      callback({ address: range.address, sheetName, values: range.values as string[][] });
    } catch {
      // ignore
    }
  };
  const onFocus = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(poll, 200);
  };

  document.addEventListener('focusin', onFocus);

  return () => {

    document.removeEventListener('focusin', onFocus);

    if (timer) clearTimeout(timer);
  };
};

export const AddChart = async (_option: IAddChartOption): Promise<string> => '';

export const setDataValidationAfterRow = async (
  _row: number,
  _colConfigs: DataValidationColConfig[],
  _urls: string[],
  _sheetName?: string,
  _address?: string,
): Promise<void> => { };

export const createPivotTable = async (
  param: {
    pivot_table_name?: string;
    source_range: string;
    rows?: number[];
    columns?: number[];
    values?: { title: string; column: number; summarize_by: string; show_as?: string }[];
    filters?: number[];
    target_sheet?: string;
    target_address?: string;
  },
): Promise<{ pivotTableName: string; values?: string[][]; address?: string }> => {
  return runSheetWrite('createPivotTable', { param });
};

export const createPivotChart = async (
  param: {
    pivot_table_name?: string;
    pivot_sheet_name?: string;
    target_sheet?: string;
    target_address?: string;
    chart_name?: string;
    chart_type?: string;
    width?: number;
    height?: number;
  },
): Promise<{ title: string; image?: string }> => {
  return runSheetWrite('createPivotChart', { param });
};

export const getPivotTables = async (
  param: {
    sheetName?: string;
  } = {},
): Promise<{ pivotTableName: string; values?: string[][]; address?: string }[]> => {
  return runSheetWrite('getPivotTables', { param });
};

export const createSlicer = async (): Promise<{ slicerName: string; position?: { left: number; top: number } }> => ({
  slicerName: '',
});

export const copySheet = (_sourceSheet: string, _targetSheet: string): string => '';
