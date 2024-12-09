import userApi from '@api/user';

import React, { createContext, useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { IUserContextState, IUserState } from 'chat-list/types/user';
import { setLicenseConfig, setToken } from 'chat-list/local/local';
const UserContext = createContext<IUserContextState>(null);
const UserProvider = ({ children }: any) => {
  const [user, setUser] = useState<IUserState>(null);
  const [points, setPoints] = useState(0);
  // const [limit, setLimit] = useState(0);
  //  time stamp , log user use start time
  const [loading, setLoading] = useState(true);
  const [openLogin, setOpenLogin] = useState(false);
  // const { loading: timestampLoading, value: timestamp, setValue: setTimestamp } = useUserProperty(timestampKey, Date.now());
  // const { loading: gpt4limitLoading, value: gpt4limit, setValue: setGpt4limit } = useUserProperty(gpt4key, 0);
  // const { loading: gpt3limitLoading, value: gpt3limit, setValue: setGpt3limit } = useUserProperty(gpt3key, 0);

  // const registUser = async () => {
  //   const user = await regist();
  //   setUser(user);
  // };

  const checkUserState = async () => {
    try {
      setLoading(true);
      const userState = await userApi.checkUser();
      const { state, email, version, exp, gptLimit, interval } = userState;
      // debugger;
      setUser({
        ...user,
        email,
        state,
        version,
        exp,
        gptLimit,
        interval,
        username: email.split('@')[0],
        isAuthenticated: true,
      });
      if (userState.key) {
        setToken(userState.key);
      }
      if (version !== 'pro' && version !== 'standard' && version !== 'trial') {
        await updatePoints();
      }
    } catch (e) {
      if (e.code == 401) {
        window.location.href = '/auth/signin';
      }
      setUser({
        ...user,
        isAuthenticated: false
      });
    } finally {
      setLoading(false);
    }
  };
  const setUserState = useCallback(async (state = {}) => {
    setUser({
      ...user,
      ...state
    })
  }, [user]);

  // const checkTimestamp = async () => {
  //   // a month
  //   if (timestampLoading) {
  //     return;
  //   }
  //   if (timestamp > 0) {
  //     if (Date.now() - timestamp > 1000 * 60 * 60 * 24 * 365) {
  //       setTimestamp(Date.now());
  //       await setGpt4limit(0);
  //       await setGpt3limit(0);
  //     }
  //   } else {
  //     setTimestamp(Date.now());
  //   }
  // }

  // const checkLimit = async () => {
  //   if (!gptFreelimitLoading && !gpt4limitLoading && !gpt3limitLoading && !timestampLoading) {
  //     await checkTimestamp();
  //     setLoading(false);
  //   }
  // }

  const updatePoints = async () => {
    try {
      const points = await userApi.getPoints();
      if (typeof points !== 'undefined') {
        setPoints(points)
      }
    } catch (e) {
      console.log(e)
    }
  }


  const checkLicense = async (licenseKey: string) => {
    try {
      setLoading(true);
      const token = await userApi.login(licenseKey);
      // console.log(token)
      setToken(token);
      await setLicenseConfig(licenseKey || '');
      const userState = await userApi.checkUser();
      const { state, email, version, exp, gptLimit, interval } = userState;
      // console.log(userState)
      setUser({
        ...user,
        email,
        state,
        version,
        exp,
        gptLimit,
        interval,
        username: email.split('@')[0],
        isAuthenticated: true
      });
      if (version !== 'pro' && version !== 'standard' && version !== 'trial' && version !== 'basic') {
        await updatePoints();
      }
    } catch (e) {
      console.log(e.message);
    } finally {
      setLoading(false);
    }
  }

  useLayoutEffect(() => {
    checkUserState();
  }, []);

  // useEffect(() => {
  //   checkLimit();
  // }, [gptFreelimitLoading, gpt4limitLoading, gpt3limitLoading, timestampLoading]);

  // useEffect(() => {
  //   updatePoints();
  // }, [user?.isAuthenticated])

  if (!user) {
    return null;
  }
  // console.log(gpt4limit, gpt3limit)
  return (
    <UserContext.Provider value={{
      loading,
      user,
      setUserState,
      points,
      updatePoints,
      checkLicense,
      openLogin,
      setOpenLogin
    }}>
      {children}
    </UserContext.Provider>
  );
};

export { UserContext, UserProvider };
