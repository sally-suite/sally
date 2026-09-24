import userApi from '@api/user';

import React, { createContext, useCallback, useLayoutEffect, useState } from 'react';
import { IUserContextState, IUserMonthlyQuota, IUserState } from 'chat-list/types/user';
import { setLicenseConfig, setToken } from 'chat-list/local/local';
import { activate, login } from 'chat-list/service/auth';

const UserContext = createContext<IUserContextState>(null);
const UserProvider = ({ children }: any) => {
  const [user, setUser] = useState<IUserState>({});
  const [points, setPoints] = useState(0);
  const [loading, setLoading] = useState(true);
  const [openLogin, setOpenLogin] = useState(false);
  const [monthlyQuota, setMonthlyQuota] = useState<IUserMonthlyQuota | undefined>(undefined);

  const checkUserState = async () => {
    try {
      setLoading(true);
      const userState = await userApi.checkUser();
      const { state, email, version, exp, gptLimit, interval, type, points, activationType } = userState;
      // License / subscription expiry check: an expired key must not keep the
      // user authenticated — force re-activation with an "expired" notice.
      let expNumber = Number(exp);
      if (expNumber && !isNaN(expNumber) && expNumber < 1e12) {
        expNumber = expNumber * 1000; // seconds → ms
      }
      const isExpired = !!expNumber && !isNaN(expNumber) && Date.now() > expNumber;
      if (isExpired) {
        setUser({
          ...user,
          type,
          email,
          state,
          version,
          exp,
          gptLimit,
          interval,
          username: email.split('@')[0],
          isAuthenticated: false,
          expired: true,
          activationType
        });
        setOpenLogin(true);
        return;
      }
      // debugger;
      setUser({
        ...user,
        type,
        email,
        state,
        version,
        exp,
        gptLimit,
        interval,
        username: email.split('@')[0],
        isAuthenticated: true,
        expired: false,
        activationType
      });
      if (userState.key) {
        setToken(userState.key);
      }
      setPoints(points);

    } catch (e) {
      // checkUser failed (e.g. 401 not activated / license expired).
      // Do not stay silently authenticated — force the activation dialog.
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
    });
  }, [user]);

  const updatePoints = async () => {
    try {
      const points = await userApi.getPoints();
      if (typeof points !== 'undefined') {
        setPoints(points);
      }
    } catch (e) {
      console.log(e);
    }
  };


  const checkLicense = async (licenseKey: string) => {
    try {
      setLoading(true);
      await activate(licenseKey);

      const userState = await userApi.checkUser();
      const { state, email, version, exp, interval, type, points } = userState;
      setUser({
        ...user,
        type,
        email,
        state,
        version,
        exp,
        interval,
        username: email.split('@')[0],
        isAuthenticated: true,
        expired: false
      });
      setPoints(points);
    } catch (e) {
      console.log(e.message);
      setUser({
        ...user,
        isAuthenticated: false
      });
    } finally {
      setLoading(false);
    }
  };

  const checkLicenseOnline = async (licenseKey: string) => {
    try {
      setLoading(true);
      // Call the desk server's POST /auth/login which proxies to sally.bot
      await login(licenseKey);
      // After successful online activation, get user state
      const userState = await userApi.checkUser();
      const { state, email, version, exp, interval, type, points, activationType } = userState;
      setUser({
        ...user,
        type,
        email,
        state,
        version,
        exp,
        interval,
        username: email.split('@')[0],
        isAuthenticated: true,
        expired: false,
        activationType
      });
      setPoints(points);
    } catch (e) {
      console.log(e.message);
      setUser({
        ...user,
        isAuthenticated: false
      });
      throw e;
    } finally {
      setLoading(false);
    }
  };

  const updateMonthlyQuota = async () => {
    try {
      const quota = await userApi.getMonthlyQuota();
      if (quota) {
        setMonthlyQuota(quota);
      }
    } catch (e) {
      console.log('Failed to get monthly quota', e);
    }
  };

  const signOut = async () => {
    setUser({
      ...user,
      isAuthenticated: false
    });
  }

  useLayoutEffect(() => {
    checkUserState();
  }, []);


  return (
    <UserContext.Provider value={{
      loading,
      user,
      setUserState,
      points,
      updatePoints,
      checkLicense,
      checkLicenseOnline,
      openLogin,
      signOut,
      setOpenLogin,
      checkUserState,
      monthlyQuota,
      updateMonthlyQuota,
    }}>
      {children}
    </UserContext.Provider>
  );
};

export { UserContext, UserProvider };
