import { render } from "code-edit";

/* Render application after Office initializes */
if (Office) {
  Office.onReady(() => {
    render();
  });
} else {
  render();
}

// if ((module as any).hot) {
//   (module as any).hot.accept("./components/App", () => {
//     const NextApp = require("./components/App").default;
//     render(NextApp);
//   });
// }
