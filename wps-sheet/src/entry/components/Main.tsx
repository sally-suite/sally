import { useState } from "react";
import sheetService from "@api/sheet";
// 模拟的ISheetService实现，用于测试
// 在实际使用时，这将被替换为真实的实现
// const mockSheetService = {
//   initSheet: async (name, titles, options) => {
//     console.log("initSheet called", { name, titles, options });
//     return "Sheet1";
//   },
//   formatTable: async (options, sheetName) => {
//     console.log("formatTable called", { options, sheetName });
//   },
//   AddChart: async (option) => {
//     console.log("AddChart called", { option });
//     return "ChartId1";
//   },
//   setDataValidationAfterRow: async (row, colConfigs, urls) => {
//     console.log("setDataValidationAfterRow called", { row, colConfigs, urls });
//   },
//   setFormula: (formula) => {
//     console.log("setFormula called", { formula });
//   },
//   transposeTable: async () => {
//     console.log("transposeTable called");
//   },
//   getValues: async (limit, sheetName, options) => {
//     console.log("getValues called", { limit, sheetName, options });
//     return JSON.stringify([["A1", "B1"], ["A2", "B2"]]);
//   },
//   setValues: async (values, sheetName) => {
//     console.log("setValues called", { values, sheetName });
//   },
//   insertImage: async (dataUrl, width, height) => {
//     console.log("insertImage called", { width, height });
//   },
//   getRowColNum: async (sheetName, rangeAddress) => {
//     console.log("getRowColNum called", { sheetName, rangeAddress });
//     return { row: 1, col: 1, rowNum: 10, colNum: 5 };
//   },
//   getRangeA1Notation: async (sheetName) => {
//     console.log("getRangeA1Notation called", { sheetName });
//     return "A1:E10";
//   },
//   showModalDialog: async (file, title, width, height, callback) => {
//     console.log("showModalDialog called", { file, title, width, height });
//   },
//   insertTable: async (value, options) => {
//     console.log("insertTable called", { value, options });
//   },
//   appendRows: async (value) => {
//     console.log("appendRows called", { value });
//   },
//   insertText: async (value) => {
//     console.log("insertText called", { value });
//   },
//   highlightRowsWithColor: async (rows, color) => {
//     console.log("highlightRowsWithColor called", { rows, color });
//   },
//   clearHighlightRows: async () => {
//     console.log("clearHighlightRows called");
//   },
//   registSelectEvent: async (callback) => {
//     console.log("registSelectEvent called");
//   },
//   runScript: async (code) => {
//     console.log("runScript called", { code });
//     return { success: true };
//   },
//   getSheetInfo: async () => {
//     console.log("getSheetInfo called");
//     return {
//       current: "Sheet1",
//       sheets: ["Sheet1", "Sheet2"],
//       sheetInfo: [
//         {
//           sheetName: "Sheet1",
//           headers: [
//             { name: "Header1", addr: "A1", row: 0, column: 0 },
//             { name: "Header2", addr: "B1", row: 0, column: 1 }
//           ],
//           dataRangeCells: "A2:B10",
//           firstThreeRowData: [["A2", "B2"], ["A3", "B3"], ["A4", "B4"]],
//           dataRowExample: [["Example1", "Example2"]]
//         }
//       ]
//     };
//   },
//   getValuesByRange: async (rowOrA1Notation, column, numRows, numColumns, sheetName) => {
//     console.log("getValuesByRange called", {
//       rowOrA1Notation, column, numRows, numColumns, sheetName
//     });
//     return JSON.stringify([["A1", "B1"], ["A2", "B2"]]);
//   },
//   setValuesByRange: async (values, rowOrA1Notation, column, numRows, numColumns, sheetName) => {
//     console.log("setValuesByRange called", {
//       values, rowOrA1Notation, column, numRows, numColumns, sheetName
//     });
//   },
//   showSidePanel: async (name, type) => {
//     console.log("showSidePanel called", { name, type });
//   },
//   getActiveRange: async () => {
//     console.log("getActiveRange called");
//     return {
//       address: "A1:B2",
//       row: 0,
//       col: 0,
//       rowNum: 2,
//       colNum: 2,
//       values: [["A1", "B1"], ["A2", "B2"]]
//     };
//   },
//   createPivotTable: async (param) => {
//     console.log("createPivotTable called", { param });
//     return {
//       image: "data:image/png;base64,...",
//       title: "Pivot Table",
//       values: [["Row", "Column", "Value"], ["R1", "C1", "100"]]
//     };
//   },
//   copySheet: (sourceSheet, targetSheet) => {
//     console.log("copySheet called", { sourceSheet, targetSheet });
//     return targetSheet;
//   },
//   activeSheet: (sheetName, dataRange) => {
//     console.log("activeSheet called", { sheetName, dataRange });
//   }
// };

const mockSheetService = sheetService; // 使用真实的sheetService实现

export default function SheetServiceTester() {
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedMethod, setSelectedMethod] = useState("");
  const [selection, setSelection] = useState("");

  // SheetService的默认测试参数
  const defaultParams = {
    initSheet: {
      name: "TestSheet",
      titles: ["Column1", "Column2", "Column3"],
      options: {
        headerRowColor: "#f2f2f2",
        headerFontColor: "#333333",
        theme: "light"
      }
    },
    formatTable: {
      options: {
        headerRowColor: "#e6f7ff",
        headerFontColor: "#1890ff",
        firstRowColor: "#ffffff",
        secondRowColor: "#f7f7f7",
      },
      sheetName: "Sheet1"
    },
    AddChart: {
      option: {
        type: "line",
        title: "Sample Chart",
        xAxisTitle: "X Axis",
        yAxisTitle: "Y Axis",
        yAxisTitles: ["Series 1"],
        isStack: false
      }
    },
    setDataValidationAfterRow: {
      row: 1,
      colConfigs: [
        { col: 0, type: "string", options: ["Option1", "Option2"] },
        { col: 1, type: "number", options: [1, 2, 3] }
      ],
      urls: []
    },
    setFormula: {
      formula: "=SUM(A1:A10)"
    },
    getValues: {
      limit: 100,
      sheetName: "Sheet1",
      options: { range: "all" }
    },
    setValues: {
      values: [
        ["Header1", "Header2", "Header3"],
        ["Value1", "Value2", "Value3"],
        ["Value4", "Value5", "Value6"]
      ],
      sheetName: "Sheet1"
    },
    insertImage: {
      dataUrl: "data:image/png;base64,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",
      width: 300,
      height: 200
    },
    getRowColNum: {
      sheetName: "Sheet1",
      rangeAddress: ""
    },
    getRangeA1Notation: {
      sheetName: "Sheet1"
    },
    showModalDialog: {
      file: "dialog.html",
      title: "Test Dialog",
      width: 600,
      height: 400
    },
    insertTable: {
      value: [
        ["Header1", "Header2"],
        ["Value1", "Value2"],
        ["Value3", "Value4"]
      ],
      options: {
        headerRowColor: "#e6f7ff",
        headerFontColor: "#1890ff"
      }
    },
    appendRows: {
      value: [
        ["NewValue1", "NewValue2"],
        ["NewValue3", "NewValue4"]
      ]
    },
    insertText: {
      value: "Sample text for testing"
    },
    highlightRowsWithColor: {
      rows: [2, 4, 6],
      color: "#ffeb3b"
    },
    runScript: {
      code: "console.log('Test script running');"
    },
    getValuesByRange: {
      rowOrA1Notation: "C5:E9",
      sheetName: "Sheet1"
    },
    setValuesByRange: {
      values: [
        ["X1", "X2"],
        ["Y1", "Y2"]
      ],
      rowOrA1Notation: "B2:C4",
      sheetName: "Sheet1"
    },
    showSidePanel: {
      name: "TestPanel",
      type: "html"
    },
    createPivotTable: {
      param: {
        pivot_table_name: "TestPivotTable",
        source_range: "Sheet1!$A$1:$B$4",
        rows: [1],
        columns: [],
        values: [
          { title: "Sum", column: 2, summarize_by: "SUM", show_as: "" }
        ],
        filters: [],
        target_sheet: "Sheet1",
        target_address: "E1"
      }
    },
    getPivotTables: {
      param: {
        sheetName: "Sheet1"
      }
    },
    createPivotChart: {
      param: {
        pivot_table_name: "TestPivotTable",
        pivot_sheet_name: "Sheet1",
        target_sheet: "Dashboard",
        target_address: "I1",
        chart_name: "PivotChart1",
        chart_type: "Column"
      }
    },
    copySheet: {
      sourceSheet: "Sheet1",
      targetSheet: "CopiedSheet"
    },
    activeSheet: {
      sheetName: "Sheet1",
      dataRange: "A1:E10"
    },
    createSlicer: {
      param: {
        pivotTableName: "TestPivotTable",
        pivotSheetName: "Sheet2",
        fieldName: "name",
        slicerName: "TestSlicer",
        position: {
          left: 100,
          top: 100
        }
      }
    }
  };

  // 调用SheetService方法并显示结果
  const callMethod = async (methodName) => {
    setSelectedMethod(methodName);
    setLoading(true);
    try {
      let params = defaultParams[methodName];
      let response;

      // 特殊处理某些方法的参数
      switch (methodName) {
        case "initSheet":
          response = await mockSheetService.initSheet(
            params.name,
            params.titles,
            params.options
          );
          break;
        case "formatTable":
          response = await mockSheetService.formatTable(
            params.options,
            params.sheetName
          );
          break;
        case "AddChart":
          response = await mockSheetService.AddChart(params.option);
          break;
        case "setDataValidationAfterRow":
          response = await mockSheetService.setDataValidationAfterRow(
            params.row,
            params.colConfigs,
            params.urls
          );
          break;
        case "setFormula":
          response = mockSheetService.setFormula(params.formula);
          break;
        case "transposeTable":
          response = await mockSheetService.transposeTable();
          break;
        case "getValues":
          response = await mockSheetService.getValues(
            params?.limit,
            params?.sheetName,
            params?.options
          );
          break;
        case "setValues":
          response = await mockSheetService.setValues(
            params.values,
            params.sheetName
          );
          break;
        case "insertImage":
          response = await mockSheetService.insertImage(
            params.dataUrl,
            params.width,
            params.height
          );
          break;
        case "getRowColNum":
          response = await mockSheetService.getRowColNum(
            params.sheetName,
            params.rangeAddress
          );
          break;
        case "getRangeA1Notation":
          response = await mockSheetService.getRangeA1Notation(
            params.sheetName
          );
          break;
        case "showModalDialog":
          response = await mockSheetService.showModalDialog(
            params.file,
            params.title,
            params.width,
            params.height
          );
          break;
        case "insertTable":
          response = await mockSheetService.insertTable(
            params.value,
            params.options
          );
          break;
        case "appendRows":
          response = await mockSheetService.appendRows(params.value);
          break;
        case "insertText":
          response = await mockSheetService.insertText(params.value);
          break;
        case "highlightRowsWithColor":
          response = await mockSheetService.highlightRowsWithColor(
            params.rows,
            params.color
          );
          break;
        case "clearHighlightRows":
          response = await mockSheetService.clearHighlightRows();
          break;
        case "runScript":
          response = await mockSheetService.runScript(params.code);
          break;
        case "getSheetInfo":
          response = await mockSheetService.getSheetInfo();
          break;
        case "getValuesByRange":
          response = await mockSheetService.getValuesByRange(
            params.rowOrA1Notation,
            params.column,
            params.numRows,
            params.numColumns,
            params.sheetName
          );
          break;
        case "setValuesByRange":
          response = await mockSheetService.setValuesByRange(
            params.values,
            params.rowOrA1Notation,
            params.column,
            params.numRows,
            params.numColumns,
            params.sheetName
          );
          break;
        case "showSidePanel":
          response = await mockSheetService.showSidePanel(
            params.name,
            params.type
          );
          break;
        case "getActiveRange":
          response = await mockSheetService.getActiveRange();
          break;
        case "createPivotTable":
          response = await mockSheetService.createPivotTable(params.param);
          break;
        case "getPivotTables":
          response = await mockSheetService.getPivotTables(params.param);
          break;
        case "createPivotChart":
          response = await mockSheetService.createPivotChart(params.param);
          break;
        case "createSlicer":
          response = await mockSheetService.createSlicer(params.param);
          break;
        case "copySheet":
          response = mockSheetService.copySheet(
            params.sourceSheet,
            params.targetSheet
          );
          break;
        case "activeSheet":
          response = mockSheetService.activeSheet(
            params.sheetName,
            params.dataRange
          );
          break;
        default:
          response = "Method not implemented";
      }

      // 显示响应结果
      setResult(
        typeof response === "object"
          ? JSON.stringify(response, null, 2)
          : String(response || "操作完成")
      );
    } catch (error) {
      setResult(`错误: ${error.message}\n\n${error.stack}`);

    } finally {
      setLoading(false);
    }
  };

  const registSelectEvent = () => {
    sheetService.registSelectEvent((e) => {
      setSelection(JSON.stringify(e, null, 2));
    })
  }

  // 获取所有方法名
  const methodNames = Object.keys(mockSheetService);

  return (
    <div className="flex flex-col p-4 bg-gray-50">
      <h1 className="text-2xl font-bold mb-4">SheetService 测试工具</h1>

      <div className="mb-6">
        <h2 className="text-lg font-semibold mb-2">方法列表</h2>
        <div className="grid grid-cols-3 gap-2">
          {methodNames.map((methodName) => (
            <button
              key={methodName}
              onClick={() => callMethod(methodName)}
              className={`p-2 rounded ${selectedMethod === methodName
                  ? "bg-blue-600 text-white"
                  : "bg-blue-100 hover:bg-blue-200 text-blue-800"
                }`}
            >
              {methodName}
            </button>
          ))}
        </div>
      </div>

      {selectedMethod && (
        <div className="mb-4">
          <h2 className="text-lg font-semibold mb-2">测试参数</h2>
          <pre className="bg-gray-100 p-3 rounded overflow-auto max-h-40 text-sm">
            {JSON.stringify(defaultParams[selectedMethod] || {}, null, 2)}
          </pre>
        </div>
      )}

      <div>
        <h2 className="text-lg font-semibold mb-2">执行结果</h2>
        {loading ? (
          <div className="text-center p-4">加载中...</div>
        ) : (
          <pre className="bg-gray-100 p-3 rounded overflow-auto max-h-96 text-sm">
            {result || "点击按钮调用方法"}
          </pre>
        )}
      </div>
      <div className="mb-6">
        <h2 className="text-lg font-semibold mb-2">事件</h2>
        <button onClick={registSelectEvent}>
          Regist Selection Change Event
        </button>
        <div className="bg-gray-100 p-3 rounded overflow-auto max-h-40 text-sm">
          {selection}
        </div>
      </div>
      <div>
        <button onClick={() => window.location.reload()} className="mt-4 px-4 py-2 bg-red-500 text-white rounded">
         relaod
        </button>
      </div>
    </div>
  );
}
