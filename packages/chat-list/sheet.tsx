/* eslint-disable @typescript-eslint/no-unused-vars */

import React from 'react';
import ChatList from 'chat-list/components/chat-list';
import CardEchart from 'chat-list/components/card-echart';
import { UserProvider } from 'chat-list/store/userContext';
import { ChatProvider } from 'chat-list/store/chatContext';
import { LocaleProvider } from '@chatui/core';
import { plugins } from 'chat-list/plugins/sheet';
import {
  createHashRouter,
  createBrowserRouter,
  createMemoryRouter,
  RouterProvider,
} from 'react-router-dom';
import 'chat-list/components/icon/svg-icons-register';

import './assets/css/styles.less';
import './assets/css/common.less';
import './assets/css/chatui-theme.less';
import './assets/css/editor.less';
import './assets/css/markdown.less';

import { createRoot } from 'react-dom/client';

const router = createHashRouter(
  [
    {
      path: '/',
      element: <ChatList />,
    },
  ],
  {
    basename: '/',
  }
);

function Main() {
  return (
    <React.StrictMode>
      <UserProvider>
        <ChatProvider docType="sheet" plugins={plugins}>
          <RouterProvider router={router} />
        </ChatProvider>
      </UserProvider>
    </React.StrictMode>
  );
}

const container = document.getElementById('root');
const root = createRoot(container); // createRoot(container!) if you use TypeScript
root.render(<Main />);
