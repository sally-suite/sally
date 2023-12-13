import sheetApi from '@api/sheet';

import React, { createContext, useLayoutEffect, useState } from 'react';
import { IUserContextState, IUserState } from 'chat-list/types/user';

const UserContext = createContext<IUserContextState>(null);

const UserProvider = ({ children }: any) => {
  const [user, setUser] = useState<IUserState>(null);
  const [limit, setLimit] = useState(0);
  const [gpt4limit, setGpt4limit] = useState(0);
  // const registUser = async () => {
  //   const user = await regist();
  //   setUser(user);
  // };
  const checkUserState = async () => {
    const userState = await sheetApi.checkUser();
    const { state, email, version, gpt, exp, gptLimit, noApiKey } = userState;

    setUser({
      ...user,
      email,
      state,
      version,
      gpt,
      exp,
      gptLimit,
      noApiKey,
      username: email.split('@')[0],
    });
    setLimit(gptLimit);
  };
  useLayoutEffect(() => {
    checkUserState();
  }, []);

  if (!user) {
    return null;
  }
  return (
    <UserContext.Provider value={{ user, limit, setUser, setLimit }}>
      {children}
    </UserContext.Provider>
  );
};

export { UserContext, UserProvider };
