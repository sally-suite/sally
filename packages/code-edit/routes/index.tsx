/* eslint-disable @typescript-eslint/no-unused-vars */
import React, { useEffect } from "react";
import Main from "../pages/main";
import { UserProvider } from "chat-list/store/userContext";

// import { createHashRouter, RouterProvider } from "react-router-dom";

// const router = createHashRouter(
//   [
//     {
//       path: "/",
//       element: <Main />,
//     },
//   ],
//   {
//     basename: "/",
//   }
// );

export default function routes() {
  useEffect(() => {
    const loading = document.getElementById("loading");
    if (loading) {
      loading.remove();
    }
  }, []);
  return (
    <React.StrictMode>
      <UserProvider>
        <Main />
      </UserProvider>
    </React.StrictMode>
  );
}
