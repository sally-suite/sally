import userApi from '@api/user';

import React, { createContext, useCallback, useLayoutEffect, useState } from 'react';
import { IUserContextState, IUserMonthlyQuota, IUserState } from 'chat-list/types/user';
import { setLicenseConfig, setToken } from 'chat-list/local/local';
import { activate, login } from 'chat-list/service/auth';
import { isRemoteAuthenticated, isRemoteConfigured, clearRemoteSession, setRemoteBaseUrl, setRemoteEmail, setRemoteToken, setRemoteSources } from 'chat-list/local/remote';
import { fetchRemoteSessionState } from 'chat-list/service/auth.remote';

const UserContext = createContext<IUserContextState>(null);

// License-validity rule shared by checkUserState and the activation flows:
// a state counts as licensed only with a key present and not past its expiry.
const hasValidLicense = (userState: { key?: string; exp?: number | string }): boolean => {
  let expNumber = Number(userState?.exp);
  if (expNumber && !isNaN(expNumber) && expNumber < 1e12) {
    expNumber = expNumber * 1000;
  }
  return !!userState?.key && (!expNumber || isNaN(expNumber) || Date.now() <= expNumber);
};

const UserProvider = ({ children }: any) => {
  const [user, setUser] = useState<IUserState>({});
  const [points, setPoints] = useState(0);
  const [loading, setLoading] = useState(true);
  const [openLogin, setOpenLogin] = useState(false);
  const [monthlyQuota, setMonthlyQuota] = useState<IUserMonthlyQuota | undefined>(undefined);

  const checkUserState = async () => {
    // Sync the client-side enterprise session cache with the server-side
    // session (single source of truth lives on the local desk server).
    try {
      const serverSession = await fetchRemoteSessionState();
      if (serverSession) {
        setRemoteBaseUrl(serverSession.url);
        setRemoteToken(serverSession.token);
        setRemoteEmail(serverSession.email);
        // Keep the full source list in sync (the single-value keys above stay
        // the DEFAULT source cache for the remote data plane).
        if (serverSession.sources) {
          setRemoteSources(serverSession.sources);
        }
        // Sally activation and the enterprise session are mutually exclusive.
        // The desk server drops its own copies (see /auth/enterprise/state);
        // here we clear the client-side license cache.
        await setToken('');
      } else if (serverSession === null) {
        // Server explicitly reports no session (not a network failure).
        clearRemoteSession();
        setRemoteSources([]);
      }
    } catch { /* ignore */ }

    // Enterprise desk with a configured remote server: local desk features
    // (local projects / local agent-loop) must not be blocked by the Sally
    // license gate. License state is tracked separately in `hasSallyLicense`.
    if (isRemoteConfigured()) {
      let hasSallyLicense = false;
      try {
        const userState = await userApi.checkUser();
        const { email, version } = userState;
        hasSallyLicense = hasValidLicense(userState);
        if (userState.key) {
          setToken(userState.key);
        }
        setUser({
          ...user,
          email,
          version,
          username: (email || '').split('@')[0],
          isAuthenticated: true,
          expired: false,
          hasSallyLicense,
          isRemoteAuthenticated: isRemoteAuthenticated(),
        });
        if (typeof userState.points !== 'undefined') {
          setPoints(userState.points);
        }
      } catch (e) {
        setUser({
          ...user,
          isAuthenticated: isRemoteAuthenticated(),
          hasSallyLicense: false,
          isRemoteAuthenticated: isRemoteAuthenticated(),
        });
      } finally {
        setLoading(false);
      }
      return;
    }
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
        activationType,
        hasSallyLicense: hasValidLicense(userState)
      });
      if (userState.key) {
        setToken(userState.key);
      }
      if (typeof points !== 'undefined') {
        setPoints(points);
      }

    } catch (e) {
      // checkUser failed (e.g. license expired server-side). Local free-use
      // mode stays authenticated — only the Sally license is degraded.
      setUser({
        ...user,
        isAuthenticated: true,
        hasSallyLicense: false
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
        expired: false,
        hasSallyLicense: hasValidLicense(userState)
      });
      if (userState.key) {
        setToken(userState.key);
      }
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
        activationType,
        hasSallyLicense: hasValidLicense(userState)
      });
      if (userState.key) {
        setToken(userState.key);
      }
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
