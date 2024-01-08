import { ISheetService } from "types/api/sheet";


const funs = [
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
  'getRowColNum',
  'getRangeA1Notation',
  'updateApiLimit',
  'showModalDialog',
  'insertTable',
  'insertText',
  'speechToText',
  'runScript'
];

const obj = funs.reduce((pre, cur) => {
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
}, {});

export default obj as ISheetService;
