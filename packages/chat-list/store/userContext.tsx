import sheetApi from '@api/sheet';

import React, { createContext, useEffect, useLayoutEffect, useState } from 'react';
import { IUserContextState, IUserState } from 'chat-list/types/user';
import useUserProperty from 'chat-list/hook/useUserProperty'
import { GPT3_LIMIT_NUM, GPT4_LIMIT_NUM } from 'chat-list/config/constant';
const UserContext = createContext<IUserContextState>(null);
const timestampKey = 'SHEET_CHAT_TIMESTAMP';
const gpt4key = `gpt4-limit-num`;
const gpt3key = `gpt3-limit-num`
const UserProvider = ({ children }: any) => {
  const [user, setUser] = useState<IUserState>(null);
  const [limit, setLimit] = useState(0);
  //  time stamp , log user use start time
  const { loading: timestampLoading, value: timestamp, setValue: setTimestamp } = useUserProperty(timestampKey, Date.now());

  const { value: gpt4limit, setValue: setGpt4limit } = useUserProperty(gpt4key, GPT4_LIMIT_NUM);
  const { value: gpt3limit, setValue: setGpt3limit } = useUserProperty(gpt3key, GPT3_LIMIT_NUM);

  // const registUser = async () => {
  //   const user = await regist();
  //   setUser(user);
  // };

  const checkUserState = async () => {
    const userState = await sheetApi.checkUser();
    const { state, email, version, gpt, exp, gptLimit, noApiKey, interval } = userState;

    setUser({
      ...user,
      email,
      state,
      version,
      gpt,
      exp,
      gptLimit,
      noApiKey,
      interval,
      username: email.split('@')[0],
    });
    setLimit(gptLimit);

  };
  const checkTimestamp = async () => {
    // a month
    if (timestampLoading) {
      return;
    }
    if (timestamp > 0) {
      debugger;
      if (Date.now() - timestamp > 1000 * 60 * 60 * 24 * 30) {
        setTimestamp(Date.now());
        setGpt4limit(GPT4_LIMIT_NUM);
        setGpt3limit(GPT3_LIMIT_NUM);
      }
    } else {
      debugger;
      setTimestamp(Date.now());
    }
  }
  useLayoutEffect(() => {
    checkUserState();
  }, []);

  useEffect(() => {
    checkTimestamp();
  }, [timestamp, timestampLoading])


  if (!user) {
    return null;
  }
  console.log(gpt4limit, gpt3limit)
  return (
    <UserContext.Provider value={{ user, limit, gpt4limit, gpt3limit, setGpt4limit, setGpt3limit, setUser, setLimit }}>
      {children}
    </UserContext.Provider>
  );
};

export { UserContext, UserProvider };
