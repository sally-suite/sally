import React from 'react';
import { createRoot } from 'react-dom/client';
import Main from './routes';
import '@share/css/styles.css';
// ReactDom.render(<Main />, document.getElementById('root'));

const container = document.getElementById('root');
const root = createRoot(container); // createRoot(container!) if you use TypeScript
root.render(<Main />);
