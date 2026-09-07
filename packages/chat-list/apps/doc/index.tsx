
import React, { } from 'react';

import { createRoot } from 'react-dom/client';
import { plugins } from 'chat-list/plugins/doc';
import { init } from 'chat-list/service/log';
import ChatList from 'chat-list/pages/chat-panel';
import { createMemoryRouter, createRoutesFromElements, Route } from 'react-router-dom';
import 'chat-list/components/icon/svg-icons-register';
import 'chat-list/assets/css/global.css';
import 'chat-list/assets/css/common.less';
import 'chat-list/assets/css/chatui-theme.less';
import 'chat-list/assets/css/editor.less';
import 'chat-list/assets/css/markdown.less';

// import CreateAgent from 'chat-list/pages/create-agent';
// // import AgentStore from 'chat-list/pages/agent-store';
// import Chat from 'chat-list/pages/chat';
import 'chat-list/locales/i18n';
// import PythonEditor from 'chat-list/pages/python-editor';
// import Bookmarks from 'chat-list/components/bookmarks';
// import History from 'chat-list/components/chat-history';
// import JavascriptEditor from 'chat-list/pages/javascript-editor';
// import SearchPaper from 'chat-list/pages/search-paper';
// import PromptManage from 'chat-list/pages/prompt-manage';
import Main from 'chat-list/components/main';

// const router = createMemoryRouter(
//   [
//     {
//       path: '/chat',
//       element: <Chat />
//     },
//     {
//       path: '/',
//       element: <ChatList />,
//     },
//     {
//       path: '/create-agent',
//       element: <CreateAgent />,
//     },
//     {
//       path: '/setting/:id',
//       element: <CreateAgent />,
//     },
//     {
//       path: '/python-editor',
//       element: <PythonEditor />,
//     },
//     {
//       path: '/javascript-editor',
//       element: <JavascriptEditor />,
//     },
//     {
//       path: '/bookmarks/:agent',
//       element: <Bookmarks />
//     },
//     {
//       path: '/history/:agent',
//       element: <History />
//     },
//     {
//       path: '/search-paper',
//       element: <SearchPaper />
//     },
//     {
//       path: '/prompt-manage',
//       element: <PromptManage />
//     },
//     {
//       path: '/:agent/*',
//       element: <ChatList />
//     },
//     // {
//     //   path: '/agent-store',
//     //   element: <AgentStore />,
//     // }
//   ],
//   {
//     basename: '/',
//   }
// );

const router = createMemoryRouter(
  createRoutesFromElements(
    <>
      <Route path="/" element={<ChatList />} />
      <Route path="/chat" lazy={() => import('chat-list/pages/chat').then(m => ({ Component: m.default }))} />
      <Route path="/create-agent" lazy={() => import('chat-list/pages/create-agent').then(m => ({ Component: m.default }))} />
      <Route path="/setting/:id" lazy={() => import('chat-list/pages/create-agent').then(m => ({ Component: m.default }))} />
      <Route path="/python-editor" lazy={() => import('chat-list/pages/python-editor').then(m => ({ Component: m.default }))} />
      <Route path="/javascript-editor" lazy={() => import('chat-list/pages/javascript-editor').then(m => ({ Component: m.default }))} />
      <Route path="/bookmarks/:agent" lazy={() => import('chat-list/components/bookmarks').then(m => ({ Component: m.default }))} />
      <Route path="/history/:agent" lazy={() => import('chat-list/components/chat-history').then(m => ({ Component: m.default }))} />
      <Route path="/search-paper" lazy={() => import('chat-list/pages/search-paper').then(m => ({ Component: m.default }))} />
      <Route path="/prompt-manage" lazy={() => import('chat-list/pages/prompt-manage').then(m => ({ Component: m.default }))} />
      <Route path="/skill-manage" lazy={() => import('chat-list/pages/skill-manage').then(m => ({ Component: m.default }))} />
      <Route path="/skill-store" lazy={() => import('chat-list/pages/skill-store').then(m => ({ Component: m.default }))} />
      <Route path="/:agent/*" element={<ChatList />} />
      <Route path="/agent-store" lazy={() => import('chat-list/pages/agent-store').then(m => ({ Component: m.default }))} />
    </>
  ),
  {
    basename: '/',
  }
);

export const render = () => {
  init();
  const container: any = document.getElementById('root');
  const root = createRoot(container); // createRoot(container!) if you use TypeScript
  root.render(<Main router={router} docType="doc" plugins={plugins} />);
};
