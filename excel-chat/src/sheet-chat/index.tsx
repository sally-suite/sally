import { render } from "chat-list/sheet";
// import { main } from '../_share/add-on/test'
// import { runPython } from 'chat-list/service/python'
// import { func } from 'chat-list/tools/sheet/create/create-by-name'
/* Render application after Office initializes */

Office.onReady(() => {
  // main();
  render();
});

// const result = runPython(`
// def main(data):
//   return data
// `, [0, 1]);
// console.log(result)
// if ((module as any).hot) {
//   (module as any).hot.accept("chat-list/sheet", () => {
//     const { render } = require("chat-list/sheet").default;
//     render();
//   });
// }

// sheetApi.initSheet('Bug List', ['a', 'b'])

// func({
//   table_name: 'Bug List',
//   table_headers: ['a', 'b'],
//   table_rows: [
//     ['a1', 'b1'],
//     ['a2', 'b2'],
//     ['a3', 'b3'],
//   ],
//   table_column_options: [{
//     name: 'a',
//     type: "string",
//     options: ['a1', 'a2', 'a3']
//   }, {
//     name: 'b',
//     type: "string",
//     options: ['b1', 'b2', 'b3']
//   }]
// })