
import { ISheetService } from "chat-list/types/api/sheet";

const funs = [
  'initSheet',
  'activeSheet',
  'copySheet',
  'AddChart',
  'formatTable',
  'setDataValidationAfterRow',
  'translateText',
  'setFormula',
  'transposeTable',
  'getValues',
  'setValues',
  'insertImage',
  'getRowColNum',
  'getRangeA1Notation',
  'showModalDialog',
  'insertTable',
  'appendRows',
  'insertText',
  'highlightRowsWithColor',
  'clearHighlightRows',
  'runScript',
  'getValuesByRange',
  'setValuesByRange',
  'showSidePanel',
  'getActiveRange',
  'createPivotTable',
  'createPivotChart',
  'getPivotTables',
  'createSlicer'
];

const obj = funs.reduce((pre: any, cur) => {
  return {
    [cur]: (...args: any[]) =>
      new Promise((resolve, reject) => {
        google.script.run
          .withSuccessHandler((result: any) => {
            resolve(result);
          })
          .withFailureHandler((error: any) => {
            reject(error);
          })
        [cur](...args);
      }),
    ...pre,
  };
}, {
  getSheetInfo(...args: any[]) {
    return new Promise((resolve, reject) => {
      google.script.run
        .withSuccessHandler((result: any) => {
          if (typeof result === 'string') {
            const json = JSON.parse(result);
            resolve(json);
          } else {
            resolve(result);
          }
        })
        .withFailureHandler((error: any) => {
          reject(error);
        })
        .getSheetInfo(...args);
    });
  }
});

export default obj as ISheetService;
