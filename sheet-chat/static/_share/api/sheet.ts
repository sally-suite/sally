
import { ISheetService } from "chat-list/types/api/sheet";

const funs = [
  'getEmail',
  'initSheet',
  // 'activeSheet',
  // 'showModalDialog',
  // 'insertRows',
  // 'appendRows',
  'AddChart',
  'getHeaderList',
  // 'getSelectedLineValues',
  // 'getSelectedLineRowsAndValues',
  // 'clearSheet',
  // 'removeSheet',
  'formatTable',
  'initDataValidationAfterRow',
  'getSheetDataInMarkdown',
  'chat',
  'translateSheetByGoogle',
  'translateSheetByGpt',
  'translateText',
  'completions',
  'setFormulaInRange',
  'transposeTable',
  'getSheetDataInJson',
  'setSheetDataInJson',
  'editSheetByGpt',
  'insertImage',
  'saveUserProperty',
  'getUserProperty',
  'getRowColNum',
  'checkUser',
  'getRangeA1Notation',
  'updateApiLimit',
  'showModalDialog',
  'insertToSelectedCells',
  'insertToDocOrSheet',
  'insertTableToDocOrSheet',
  'insertTextToDocOrSheet',
  'speechToText'
];

const obj = funs.reduce((pre, cur) => {
  return {
    [cur]: (...args: any[]) =>
      new Promise((resolve, reject) => {
        google.script.run
          .withSuccessHandler((result) => {
            resolve(result);
          })
          .withFailureHandler((error) => {
            reject(error);
          })
        [cur](...args);
      }),
    ...pre,
  };
}, {});

export default obj as ISheetService;
