import userApi from '@api/user';

import React, { createContext, useCallback, useLayoutEffect, useState } from 'react';
import { IUserContextState, IUserState } from 'chat-list/types/user';
import { getLicenseConfig, setLicenseConfig, getToken, setToken } from 'chat-list/local/local';
import { login } from 'chat-list/service/auth';
import { pluginSsoLogin } from 'chat-list/service/plugin-sso';
import EricPromo from 'chat-list/components/eric-promo';
import Loading from 'chat-list/components/loading';
import { cn } from 'chat-list/lib/utils';

const UserContext = createContext<IUserContextState>(null);

const UserProvider = ({ children }: any) => {
  const [user, setUser] = useState<IUserState>(null);
  const [points, setPoints] = useState(0);
  const [loading, setLoading] = useState(true);
  const [openLogin, setOpenLogin] = useState(false);
  const [monthlyQuota, setMonthlyQuota] = useState(null)

  const checkUserState = async (retrySso = false) => {
    // check token first
    // if token not exist, try the OnlyOffice plugin SSO auto login/register
    // (host editor passed user info -> POST /auth/plugin-sso -> JWT)
    // if SSO is unavailable (no plugin user info / disabled), fall back to
    // the standard flow: show the login panel via AppGate
    // if toke exist, use api request to check token is expire
    // if return 401, retry plugin SSO once, else show login form
    try {
      setLoading(true);
      let token = await getToken();

      if (!token) {
        // Silent plugin SSO: exchanges the host-editor user info for a token.
        try {
          const ssoToken = await pluginSsoLogin();
          if (ssoToken) {
            token = ssoToken;
            setToken(token);
          }
        } catch (e) {
          console.log('[plugin-sso] auto login failed:', e);
        }
      }

      if (!token) {
        // No token and no plugin identity -> standard (non-intrusive) path:
        // mark unauthenticated so the AppGate shows the login panel.
        setUser({
          ...user,
          isAuthenticated: false
        });
        return;
      }

      const userState = await userApi.checkUser();
      const { state, email, version, exp, interval, type, points } = userState;
      // console.log(userState)
      setUser({
        ...user,
        type,
        email,
        state,
        version,
        exp,
        interval,
        username: email.split('@')[0],
        isAuthenticated: true
      });
      if (userState.key) {
        setToken(userState.key);
      }
      setPoints(points);
      updateMonthlyQuota();
    } catch (e) {
      if (e.code == 401) {
        // Token expired/invalid: retry plugin SSO once (only on the initial
        // attempt, not on the retry itself) before falling back to login.
        if (!retrySso) {
          try {
            const ssoToken = await pluginSsoLogin();
            if (ssoToken) {
              setToken(ssoToken);
              await checkUserState(true);
              return;
            }
          } catch (ssoError) {
            console.log('[plugin-sso] re-login failed:', ssoError);
          }
        }
        setToken('');
        setUser({
          ...user,
          isAuthenticated: false
        });
      }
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

  const signOut = async () => {
    setToken('');
    await setLicenseConfig('');
    setUser({
      ...user,
      isAuthenticated: false
    })
    setOpenLogin(true);
  }

  const updateMonthlyQuota = async () => {
    try {
      const quota = await userApi.getMonthlyQuota();
      if (quota) {
        setMonthlyQuota(quota);
      }
    } catch (e) {
      console.log(e);
    }
  }

  useLayoutEffect(() => {
    checkUserState();
    // loadApiLimit();
  }, []);


  if (!user) {
    // Avoid a blank screen while auth state is being restored.
    return (
      <div className={cn('flex fixed flex-col h-screen top-0 bottom-0 right-0 left-0 z-50 bg-white dark:bg-black items-center justify-center')}>
        <Loading />
      </div>
    )
  }

  return (
    <UserContext.Provider value={{
      loading,
      user,
      setUserState,
      points,
      updatePoints,
      signOut,
      openLogin,
      setOpenLogin,
      checkUserState,
      updateMonthlyQuota,
      monthlyQuota
    }}>
      {children}
      <EricPromo loading={loading} user={user} points={points} />
    </UserContext.Provider>
  );
};

export { UserContext, UserProvider };
