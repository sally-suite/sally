import sheetApi from '@api/sheet';

import React, { createContext, useEffect, useLayoutEffect, useState } from 'react';
import { IUserContextState, IUserState } from 'chat-list/types/user';
import useUserProperty from 'chat-list/hook/useUserProperty'
import { GPT4_LIMIT_NUM } from 'chat-list/config/constant';
const UserContext = createContext<IUserContextState>(null);
const key = `gpt4-limit-${new Date().getFullYear()}-${new Date().getMonth()}`
const UserProvider = ({ children }: any) => {
  const [user, setUser] = useState<IUserState>(null);
  const [limit, setLimit] = useState(0);
  const { value: gpt4limit, setValue: setGpt4limit } = useUserProperty(key, GPT4_LIMIT_NUM);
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
    <UserContext.Provider value={{ user, limit, gpt4limit, setGpt4limit, setUser, setLimit }}>
      {children}
    </UserContext.Provider>
  );
};

export { UserContext, UserProvider };
