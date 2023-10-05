import React from "react";

import Main from "./routes";
import { createRoot } from "react-dom/client";

import "chat-list/assets/css/styles.less";
import "chat-list/assets/css/common.less";
import "chat-list/assets/css/markdown.less";
import "chat-list/assets/css/editor.less";

export default Main;

export const render = () => {
  const container: any = document.getElementById("root");
  const root = createRoot(container); // createRoot(container!) if you use TypeScript
  root.render(<Main />);
};
