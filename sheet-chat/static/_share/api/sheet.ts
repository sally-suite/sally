
import { ISheetService } from "chat-list/types/api/sheet";

const funs = [
  'getEmail',
  'initSheet',
  'AddChart',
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
  'setUserProperty',
  'getUserProperty',
  'getRowColNum',
  'checkUser',
  'getRangeA1Notation',
  'updateApiLimit',
  'showModalDialog',
  'insertTable',
  'appendRows',
  'insertText',
  'speechToText',
  'highlightRowsWithColor',
  'clearHighlightRows'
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
