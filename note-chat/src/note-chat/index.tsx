import { render } from "chat-list/apps/note";

/* Render application after Office initializes */

Office.onReady(() => {
    render();
});
