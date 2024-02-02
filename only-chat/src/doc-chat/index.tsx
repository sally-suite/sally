import { render } from "chat-list/doc";
debugger;
/* Render application after Office initializes */
// an Chat plugin of AI
(function (window, undefined) {
    console.log('======')
    if (window.Asc) {
        window.Asc.plugin.init = function () {
            debugger;
            render();
        };
        window.Asc.plugin.onChangeContentControl = function (control) {
            console.log(control)
        };
        window.Asc.plugin.inputHelper_onSelectItem = function (item) {
            console.log(item)
            if (!item)
                return;

            window.Asc.plugin.executeMethod("InputText", [item.text, window.Asc.plugin.currentText]);
            window.Asc.plugin.getInputHelper().unShow();
        };
        window.Asc.plugin.event_onAddComment = function (comment) {
            console.log(comment)
        };
    } else {
        render();
    }


})(window, undefined);
render();
// if ((module as any).hot) {
//   (module as any).hot.accept("./components/App", () => {
//     const NextApp = require("./components/App").default;
//     render(NextApp);
//   });
// }
