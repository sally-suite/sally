// import { render } from "chat-list/apps/doc";

// render();

import React from 'react';

import { createRoot } from 'react-dom/client';
// import Main from '../components/Main';
// import App from '../components/App';
import ribbon from '../components/ribbon.dev.js';
import 'chat-list/components/icon/svg-icons-register';
import 'chat-list/assets/css/global.css';
import 'chat-list/assets/css/common.less';
import 'chat-list/assets/css/chatui-theme.less';
import 'chat-list/assets/css/editor.less';
import 'chat-list/assets/css/markdown.less';

window.ribbon = ribbon;

const container = document.getElementById('root');
const root = createRoot(container); // createRoot(container!) if you use TypeScript
root.render(
    // <App>
    //     <Main />
    // </App>
    <div/>
);