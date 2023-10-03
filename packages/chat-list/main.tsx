/* eslint-disable @typescript-eslint/no-unused-vars */

import React from 'react';
import ChatList from 'chat-list/components/chat-list';
import { UserProvider } from 'chat-list/store/userContext';
import { ChatProvider } from 'chat-list/store/chatContext';
// import { createHashRouter, RouterProvider } from 'react-router-dom';
import 'chat-list/components/icon/svg-icons-register';

import './assets/css/styles.less';
import './assets/css/common.less';
import './assets/css/chatui-theme.less';
import './assets/css/editor.less';
import './assets/css/markdown.less';

import { DocType, IChatPlugin } from './types/plugin';

// const router = createHashRouter(
//   [
//     {
//       path: '/',
//       element: <ChatList />,
//     },
//   ],
//   {
//     basename: '/',
//   }
// );

interface IMainProps {
  docType: DocType;
  plugins: IChatPlugin[];
}

export default function Main({ docType, plugins }: IMainProps) {
  return (
    <React.StrictMode>
      <UserProvider>
        <ChatProvider docType={docType} plugins={plugins}>
          {/* <RouterProvider router={router} /> */}
          <ChatList />
        </ChatProvider>
      </UserProvider>
    </React.StrictMode>
  );
}
