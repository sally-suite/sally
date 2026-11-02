/**
 * Sheet API 测试样例（对应 sally-chat/static/_share/add-on/sheet-edit.ts / sheet-read.ts 接口）
 */
export const SHEET_CASES = [
  {
    name: 'SC-R1: 读取工作表信息',
    method: 'getSheetInfo',
    args: {},
  },
  {
    name: 'SC-R2: 读取已用区域（前20行）',
    method: 'getValues',
    args: { limit: 20, options: { range: 'default' } },
  },
  {
    name: 'SC-R3: A1 范围读取（含公式）',
    method: 'getValuesByRange',
    args: { rowOrA1Notation: 'A1:E10', includeFormulas: true },
  },
  {
    name: 'SC-R4: 行列号范围读取',
    method: 'getValuesByRange',
    args: { rowOrA1Notation: 1, column: 1, numRows: 5, numColumns: 4 },
  },
  {
    name: 'SC-R5: 当前选区',
    method: 'getActiveRange',
    args: {},
  },
  {
    name: 'SC-R6: 选区 A1 地址',
    method: 'getRangeA1Notation',
    args: {},
  },
  {
    name: 'SC-R7: 解析范围行列数',
    method: 'getRowColNum',
    args: { rangeAddress: 'A1:E10' },
  },
  {
    name: 'SC-W1: A1 起点 写入二维数据',
    method: 'setValuesByRange',
    args: {
      values: [
        ['名称', '数量', '单价', '金额'],
        ['苹果', '10', '3.5', '35'],
        ['香蕉', '20', '2', '40'],
      ],
      rowOrA1Notation: 'A1',
    },
  },
  {
    name: 'SC-W2: 行列号写入',
    method: 'setValuesByRange',
    args: {
      values: [['x', 'y'], ['1', '2']],
      rowOrA1Notation: 1,
      column: 1,
      numRows: 2,
      numColumns: 2,
    },
  },
  {
    name: 'SC-W3: 写入当前选区',
    method: 'setValues',
    args: { values: [['A1', 'B1'], ['A2', 'B2']] },
  },
  {
    name: 'SC-W4: 活动单元格写文本',
    method: 'insertText',
    args: { value: 'Hello from Sheet API Tester' },
  },
  {
    name: 'SC-W5: 选区插入表格',
    method: 'insertTable',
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
    name: 'SC-W6: 追加行',
    method: 'appendRows',
    args: {
      value: [
        ['Carol', '测试', 'B'],
        ['Dave', '运维', 'A-'],
      ],
    },
  },
  {
    name: 'SC-W7: 写公式',
    method: 'setFormula',
    args: { formula: '=SUM(B2:B10)' },
  },
  {
    name: 'SC-W8: 转置选区',
    method: 'transposeTable',
    args: {},
  },
  {
    name: 'SC-W9: 高亮指定行',
    method: 'highlightRowsWithColor',
    args: { rows: [2, 3], color: '#FFF3B0' },
  },
  {
    name: 'SC-W10: 清除高亮',
    method: 'clearHighlightRows',
    args: {},
  },
  {
    name: 'SC-W11: 新建工作表并写表头',
    method: 'initSheet',
    args: { name: '测试表', titles: ['列A', '列B', '列C'] },
  },
  {
    name: 'SC-W12: 切换工作表并定位',
    method: 'activeSheet',
    args: { sheetName: '测试表', dataRange: 'A1' },
  },
  {
    name: 'SC-W13: 复制工作表',
    method: 'copySheet',
    args: { sourceSheet: '测试表', targetSheet: '测试表副本' },
  },
  {
    name: 'SC-W14: 插入图片',
    method: 'insertImage',
    args: {
      dataUrl:
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      width: 120,
      height: 80,
    },
  },
  {
    name: 'SC-W15: 数据透视表（按名称汇总金额，写入新区域）',
    method: 'createPivotTable',
    args: {
      param: {
        pivot_table_name: '数据透视表1',
        source_range: 'A1:D10',
        rows: [0],
        values: [{ title: '金额求和', column: 3, summarize_by: 'sum' }],
        target_address: 'F2',
      },
    },
  },
  {
    name: 'SC-W16: 数据透视图（基于透视表1，柱状图）',
    method: 'createPivotChart',
    args: {
      param: {
        pivot_table_name: '数据透视表1',
        target_address: 'F15',
        chart_name: '透视图表',
        chart_type: 'column',
        width: 480,
        height: 300,
      },
    },
  },
  {
    name: 'SC-W17: 数据透视交叉表（行=名称，列=数量维度）',
    method: 'createPivotTable',
    args: {
      param: {
        source_range: 'A1:D10',
        rows: [0],
        columns: [1],
        values: [{ title: '金额求和', column: 3, summarize_by: 'sum' }],
        target_sheet: '透视交叉表',
      },
    },
  },
  {
    name: 'SC-X1: runScript 写 A1',
    method: 'runScript',
    args: {
      code: 'var ws = Api.GetActiveSheet();\nws.GetRange("A1").SetValue("runScript OK");',
      language: 'javascript',
    },
  },
  {
    name: 'SC-X2: AddChart（空实现占位）',
    method: 'AddChart',
    args: {
      option: {
        type: 'bar',
        title: '示例图表',
        xAxisTitle: 'X',
        yAxisTitle: 'Y',
        yAxisTitles: [],
        isStack: false,
      },
    },
  },
];
