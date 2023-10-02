import React from 'react';
// import ReactDom from 'react-dom';
import Main from './routes';
import '@share/css/styles.css';
import '@share/css/markdown.less';
import 'chat-list/components/icon';
import { createRoot } from 'react-dom/client';
// ReactDom.render(<Main />, document.getElementById('root'));

const container = document.getElementById('root');
const root = createRoot(container); // createRoot(container!) if you use TypeScript
root.render(<Main />);
