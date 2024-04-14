import { render } from "chat-list/sheet";

if (process.env.NODE_ENV === 'development') {
  render();
}
if (process.env.NODE_ENV === 'production') {
  Office.onReady(() => {
    render();
  });

}
