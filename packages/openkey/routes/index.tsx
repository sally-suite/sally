/* eslint-disable @typescript-eslint/no-unused-vars */
import React from 'react';
import Setting from '../pages/setting';
import { UserProvider } from 'chat-list/store/userContext';

// const router = createHashRouter(
//   [
//     {
//       path: '/',
//       element: <Setting />,
//     },
//   ],
//   {
//     basename: '/',
//   }
// );

export default function routes() {
  return (
    <React.StrictMode>
      <UserProvider>
        <Setting />
      </UserProvider>
    </React.StrictMode>
  );
}
