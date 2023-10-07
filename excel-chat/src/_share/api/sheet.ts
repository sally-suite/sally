
import { ISheetService } from "chat-list/types/api/sheet";

const funs = [
  'getEmail',
  'initSheet',
  // 'activeSheet',
  // 'showModalDialog',
  // 'insertRows',
  // 'appendRows',
  'AddChart',
  // 'getSelectedLineValues',
  // 'getSelectedLineRowsAndValues',
  // 'clearSheet',
  // 'removeSheet',
  'formatTable',
  'setDataValidationAfterRow',
  'chat',
  'translateText',
  'completions',
  'setFormula',
  'transposeTable',
  'getValues',
  'setValues',
  'insertImage',
  'saveUserProperty',
  'getUserProperty',
  'getRowColNum',
  'checkUser',
  'getRangeA1Notation',
  'updateApiLimit',
  'showModalDialog',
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
