import { DataValidationColConfig, ITableOption, ISheetService } from '../types/api/sheet'

class SheetServiceMock implements ISheetService {
  appendRows: (value: string[][]) => Promise<void>;
  highlightRowsWithColor: (rows: number[], color: string) => Promise<void>;
  clearHighlightRows: () => Promise<void>;
  showModalDialog: (file: string, title: string, width?: number, height?: number) => Promise<void>;
  insertTable: (value: string[][], options: ITableOption) => Promise<void>;
  sleep() {
    return new Promise((resolve) => {
      setTimeout(resolve, 2000);
    });
  }

  initSheet: (name: string, titles?: string[], options?: ITableOption) => Promise<void> = () => void 0;
  formatTable: (options?: ITableOption) => Promise<void> = () => void 0;
  AddChart: (type: string, title: string, xAxisTitle: string, yAxisTitle: string, yAxisTitles: string[]) => Promise<string> = () => void 0;
  setDataValidationAfterRow: (row: number, colConfigs: DataValidationColConfig[], urls: string[]) => Promise<void> = () => void 0;


  translateText: (text: string, sourceLanguage: string, targetLanguage: string) => Promise<string> = () => void 0;
  setFormula: (formula: string) => void = () => void 0;
  transposeTable: () => Promise<void> = () => void 0;
  getValues: () => Promise<string> = () => {
    return Promise.resolve(JSON.stringify([
      [
        "City",
        "Sales",
        "Orders",
        "Revenue"
      ],
      [
        "Denver",
        "$6,600",
        33,
        1800
      ],
      [
        "Dallas",
        "$6,500",
        34,
        1900
      ],
      [
        "Houston",
        "$6,200",
        35,
        1800
      ],
      [
        "Phoenix",
        "$6,000",
        32,
        1700
      ],
      [
        "Huntsville",
        "$5,800",
        31,
        1600
      ]
    ] as unknown as string[][]));
  };
  setValues: (values: string[][]) => Promise<void> = () => void 0;
  insertImage: (dataUrl: string) => Promise<void> = () => void 0;

  getRowColNum: () => Promise<{ rowNum: number; colNum: number; }> = () => {
    return Promise.resolve({
      rowNum: 5,
      colNum: 6
    })
  };

  getRangeA1Notation = async () => {
    return "A1:F5"
  };
  insertText = async () => {
    await this.sleep();
  };
  registSelectEvent = async () => {
    console.log('selecte')
  }
  runScript = async (code: string, functionName: string) => {
    console.log(code, functionName)
    await this.sleep();
  };
}
export default new SheetServiceMock();