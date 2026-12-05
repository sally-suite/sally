import { render } from 'chat-list/apps/ai-format';
// import { render } from 'chat-list/apps/slide/test';

(function (window, undefined) {
    if (window.Asc) {
        window.Asc.plugin.init = function () {
             render();
        };
    } else {
        render();
    }
})(window, undefined);