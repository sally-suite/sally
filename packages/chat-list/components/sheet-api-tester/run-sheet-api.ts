import type { ISheetService } from 'chat-list/types/api/sheet';

export type SheetApiMethodName = keyof Pick<
  ISheetService,
  | 'getSheetInfo'
  | 'getValues'
  | 'getValuesByRange'
  | 'getActiveRange'
  | 'getRangeA1Notation'
  | 'getRowColNum'
  | 'getDocInfo'
  | 'setValues'
  | 'setValuesByRange'
  | 'insertText'
  | 'insertTable'
  | 'appendRows'
  | 'setFormula'
  | 'transposeTable'
  | 'highlightRowsWithColor'
  | 'clearHighlightRows'
  | 'insertImage'
  | 'initSheet'
  | 'activeSheet'
  | 'copySheet'
  | 'formatTable'
  | 'AddChart'
  | 'setDataValidationAfterRow'
  | 'showSidePanel'
  | 'showModalDialog'
  | 'runScript'
  | 'createPivotTable'
  | 'createPivotChart'
  | 'getPivotTables'
  | 'createSlicer'
>;

type Invoker = (api: ISheetService, params: Record<string, unknown>) => Promise<unknown> | unknown;

const INVOKERS: Record<string, Invoker> = {
  // ---- 读取（sheet-read.ts）----
  getSheetInfo: (api) => api.getSheetInfo(),
  getValues: (api, p) =>
    api.getValues(
      p.limit as number | undefined,
      p.sheetName as string | undefined,
      p.options as { range: 'all' | 'default'; includeFormulas?: boolean } | undefined,
    ),
  getValuesByRange: (api, p) =>
    api.getValuesByRange(
      p.rowOrA1Notation as number | string,
      p.column as number | undefined,
      p.numRows as number | undefined,
      p.numColumns as number | undefined,
      p.sheetName as string | undefined,
      p.includeFormulas as boolean | undefined,
    ),
  getActiveRange: (api) => api.getActiveRange(),
  getRangeA1Notation: (api, p) => api.getRangeA1Notation(p.sheetName as string | undefined),
  getRowColNum: (api, p) =>
    api.getRowColNum(p.sheetName as string | undefined, p.rangeAddress as string | undefined),
  getDocInfo: (api) => api.getDocInfo?.(),

  // ---- 写入（sheet-edit.ts）----
  setValues: (api, p) =>
    api.setValues(
      p.values as string[][],
      p.sheetName as string | undefined,
      p.address as string | undefined,
    ),
  setValuesByRange: (api, p) =>
    api.setValuesByRange(
      p.values as string[][],
      p.rowOrA1Notation as number | string,
      p.column as number | undefined,
      p.numRows as number | undefined,
      p.numColumns as number | undefined,
      p.sheetName as string | undefined,
    ),
  insertText: (api, p) => api.insertText(p.value as string),
  insertTable: (api, p) => api.insertTable(p.value as string[][], p.options as any),
  appendRows: (api, p) => api.appendRows(p.value as string[][]),
  setFormula: (api, p) => {
    api.setFormula(p.formula as string);
    return { ok: true };
  },
  transposeTable: (api) => api.transposeTable(),
  highlightRowsWithColor: (api, p) =>
    api.highlightRowsWithColor(p.rows as number[], p.color as string),
  clearHighlightRows: (api) => api.clearHighlightRows(),
  insertImage: (api, p) =>
    api.insertImage(p.dataUrl as string, p.width as number | undefined, p.height as number | undefined),
  initSheet: (api, p) => api.initSheet(p.name as string | undefined, p.titles as string[] | undefined, p.options as any),
  activeSheet: (api, p) => {
    api.activeSheet(p.sheetName as string, p.dataRange as string | undefined);
    return { ok: true };
  },
  copySheet: (api, p) => api.copySheet(p.sourceSheet as string, p.targetSheet as string),
  formatTable: (api, p) => api.formatTable(p.options as any, p.sheetName as string | undefined, p.address as string | undefined),

  // ---- 其他 ----
  AddChart: (api, p) => api.AddChart(p.option as any),
  setDataValidationAfterRow: (api, p) =>
    api.setDataValidationAfterRow(
      p.row as number,
      p.colConfigs as any,
      p.urls as string[],
      p.sheetName as string | undefined,
      p.address as string | undefined,
    ),
  showSidePanel: (api, p) => api.showSidePanel(p.name as string, p.type as string),
  showModalDialog: (api, p) =>
    api.showModalDialog(p.file as string, p.title as string, p.width as number | undefined, p.height as number | undefined),
  runScript: (api, p) => api.runScript(p.code as string, p.language as string | undefined),
  createPivotTable: (api, p) => api.createPivotTable(p.param as any),
  createPivotChart: (api, p) => api.createPivotChart(p.param as any),
  getPivotTables: (api, p) => api.getPivotTables(p.param as any),
  createSlicer: (api, p) => api.createSlicer(p.param as any),
};

export const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

export const SHEET_API_METHOD_DEFAULTS: { name: SheetApiMethodName; args: Record<string, unknown> }[] = [
  { name: 'getSheetInfo', args: {} },
  { name: 'getValues', args: { limit: 20, options: { range: 'default' } } },
  { name: 'getValuesByRange', args: { rowOrA1Notation: 'A1:D10', includeFormulas: true } },
  { name: 'getActiveRange', args: {} },
  { name: 'getRangeA1Notation', args: {} },
  { name: 'getRowColNum', args: { rangeAddress: 'A1:D10' } },
  { name: 'getDocInfo', args: {} },
  {
    name: 'setValuesByRange',
    args: {
      values: [
        ['名称', '数量', '单价', '金额'],
        ['苹果', '10', '3.5', '35'],
        ['香蕉', '20', '2', '40'],
      ],
      rowOrA1Notation: 'A1',
    },
  },
  { name: 'setValues', args: { values: [['A1', 'B1'], ['A2', 'B2']] } },
  { name: 'insertText', args: { value: 'Hello from Sheet API Tester' } },
  {
    name: 'insertTable',
    args: {
      value: [
        ['姓名', '部门', '绩效'],
        ['Alice', '工程', 'A'],
        ['Bob', '产品', 'B+'],
      ],
      options: { headerRowColor: '#D0E4F7' },
    },
  },
  {
    name: 'appendRows',
    args: {
      value: [
        ['Carol', '测试', 'B'],
        ['Dave', '运维', 'A-'],
      ],
    },
  },
  { name: 'setFormula', args: { formula: '=SUM(B2:B10)' } },
  { name: 'transposeTable', args: {} },
  { name: 'highlightRowsWithColor', args: { rows: [2, 3], color: '#FFF3B0' } },
  { name: 'clearHighlightRows', args: {} },
  { name: 'insertImage', args: { dataUrl: '', width: 120, height: 80 } },
  { name: 'initSheet', args: { name: '测试表', titles: ['列A', '列B', '列C'] } },
  { name: 'activeSheet', args: { sheetName: '', dataRange: '' } },
  { name: 'copySheet', args: { sourceSheet: '', targetSheet: '副本' } },
  { name: 'formatTable', args: { options: { headerRowColor: '#E5E5E5' } } },
  { name: 'AddChart', args: { option: { type: 'bar', title: '示例图表', xAxisTitle: 'X', yAxisTitle: 'Y', yAxisTitles: [], isStack: false } } },
  { name: 'setDataValidationAfterRow', args: { row: 1, colConfigs: [], urls: [] } },
  { name: 'showSidePanel', args: { name: '', type: '' } },
  { name: 'showModalDialog', args: { file: '', title: '对话框' } },
  {
    name: 'runScript',
    args: {
      code: 'var ws = Api.GetActiveSheet();\nws.GetRange("A1").SetValue("runScript OK");',
      language: 'javascript',
    },
  },
  {
    name: 'createPivotTable',
    args: {
      param: {
        pivot_table_name: '数据透视表1',
        source_range: 'A1:D10',
        rows: [0],
        columns: [],
        values: [{ title: '金额求和', column: 3, summarize_by: 'sum' }],
        filters: [],
        target_sheet: '',
        target_address: '',
      },
    },
  },
  {
    name: 'createPivotChart',
    args: {
      param: {
        pivot_table_name: '数据透视表1',
        pivot_sheet_name: '',
        target_sheet: '',
        target_address: 'F2',
        chart_name: '透视图表',
        chart_type: 'column',
        width: 480,
        height: 300,
      },
    },
  },
  { name: 'getPivotTables', args: { param: {} } },
  { name: 'createSlicer', args: { param: { pivotTableName: '', fieldName: '' } } },
];

export async function invokeSheetApiMethod(
  api: ISheetService,
  methodName: string,
  params: Record<string, unknown> = {}
): Promise<unknown> {
  const invoker = INVOKERS[methodName];
  if (!invoker) {
    throw new Error(`Method ${methodName} is not registered in sheet API tester`);
  }
  const fn = (api as Record<string, unknown>)[methodName];
  if (typeof fn !== 'function') {
    throw new Error(`Method ${methodName} is not available on sheetApi (host may not implement it)`);
  }
  return await invoker(api, params);
}

/** 可在浏览器控制台或插件内批量跑用例：import sheetApi from '@api/sheet' */
export async function runSheetApiBatch(
  api: ISheetService,
  cases: { method: string; args?: Record<string, unknown> }[],
  log: (msg: string) => void = console.log
): Promise<{ method: string; ok: boolean; result?: unknown; error?: string }[]> {
  const results: { method: string; ok: boolean; result?: unknown; error?: string }[] = [];
  for (const c of cases) {
    try {
      log(`→ ${c.method}`);
      const result = await invokeSheetApiMethod(api, c.method, c.args ?? {});
      results.push({ method: c.method, ok: true, result });
      log(`✓ ${c.method}`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      results.push({ method: c.method, ok: false, error: message });
      log(`✗ ${c.method}: ${message}`);
    }
  }
  return results;
}

/** 只读 smoke：打开表格后快速验证 host 是否正常 */
export const SHEET_API_SMOKE_CASES: { method: string; args?: Record<string, unknown> }[] = [
  { method: 'getDocInfo' },
  { method: 'getSheetInfo' },
  { method: 'getValues', args: { limit: 10 } },
  { method: 'getValuesByRange', args: { rowOrA1Notation: 'A1:E10' } },
  { method: 'getActiveRange' },
  { method: 'getRangeA1Notation' },
  { method: 'getRowColNum', args: { rangeAddress: 'A1:E10' } },
];
