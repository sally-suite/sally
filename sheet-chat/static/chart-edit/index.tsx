import React from 'react';
import { createRoot } from 'react-dom/client';

import Main from './routes';
import '@share/css/styles.css';
import 'chat-list/assets/css/common.less';
import 'chat-list/assets/css/markdown.less';

const container = document.getElementById('root');
const root = createRoot(container); // createRoot(container!) if you use TypeScript
root.render(<Main />);
