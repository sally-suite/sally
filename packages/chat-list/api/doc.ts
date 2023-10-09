import { IDocService } from "../types/api/doc";

const funs = [
  'insertTable',
  'insertText',
  'translateDocByGpt',
  'translateDocByGoogle',
  'getSelectedText'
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

export default obj as IDocService;
