import React from 'react';

import { createRoot } from 'react-dom/client';
import Main from './components/App';
import ribbon from './components/ribbon';
window.ribbon = ribbon;

const container = document.getElementById('root');
const root = createRoot(container); // createRoot(container!) if you use TypeScript
root.render(<Main />);