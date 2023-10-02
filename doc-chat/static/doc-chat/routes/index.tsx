/* eslint-disable @typescript-eslint/no-unused-vars */
import React from 'react';
import ChatList from 'chat-list/components/chat-list';
import { UserProvider } from 'chat-list/store/userContext';
import { ChatProvider } from 'chat-list/store/chatContext';
import { plugins } from 'chat-list/plugins/doc';
import { createHashRouter, RouterProvider } from 'react-router-dom';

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

export default function routes() {
  return (
    <React.StrictMode>
      <UserProvider>
        <ChatProvider docType="doc" plugins={plugins}>
          <RouterProvider router={router} />
        </ChatProvider>
      </UserProvider>
    </React.StrictMode>
  );
}
