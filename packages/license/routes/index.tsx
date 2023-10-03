/* eslint-disable @typescript-eslint/no-unused-vars */
import React, { useEffect } from "react";
// import Setting from "../pages/setting";
import UserState from "../pages/user-state";
import { UserProvider } from "chat-list/store/userContext";
// import { ChatProvider } from "chat-list/store/chatContext";
// import { LocaleProvider } from "@chatui/core";

// import {
//   createHashRouter,
//   createBrowserRouter,
//   createMemoryRouter,
//   RouterProvider,
// } from "react-router-dom";

// const router = createHashRouter(
//   [
//     {
//       path: "/",
//       element: <UserState />,
//     },
//   ],
//   {
//     basename: "/",
//   }
// );

export default function routes() {
  return (
    <React.StrictMode>
      <UserProvider>
        <UserState />
      </UserProvider>
    </React.StrictMode>
  );
}
