import { render } from "chat-list/apps/doc";

render();

// for test api
// import React from 'react';
// import { createRoot } from 'react-dom/client';
// import Main from '../_api-test/components/Main';
// import ribbon from '../_api-test/components/ribbon';

// interface Window {
//     ribbon: any;
// }

// (window as unknown as Window).ribbon = ribbon;

// const container = document.getElementById('root');
// const root = createRoot(container); // createRoot(container!) if you use TypeScript
// root.render(<Main />);