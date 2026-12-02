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

/**
 * 启动鉴权的兜底超时。
 *
 * 服务器不可达时（地址失效 / 无网络 / 公网 IP 被黑洞），fetch 会一直挂起
 * 而不是 reject —— 表现为 App 永远停在启动 loading 上。
 * 超时后按「未登录」处理，落到登录页（登录页有企业端切换器可改地址自救）。
 */
const AUTH_CHECK_TIMEOUT = 10000;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timeout after ${ms}ms`));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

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
          const ssoToken = await withTimeout(pluginSsoLogin(), AUTH_CHECK_TIMEOUT, 'plugin-sso');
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

      const userState = await withTimeout(userApi.checkUser(), AUTH_CHECK_TIMEOUT, 'check-user');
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
            const ssoToken = await withTimeout(pluginSsoLogin(), AUTH_CHECK_TIMEOUT, 'plugin-sso-retry');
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
      } else {
        // 非 401 失败（网络不通 / 5xx / 响应异常）：token 保留在本地，
        // 但必须放行到登录页 —— 否则 user 恒为 null，会永远卡在
        // `if (!user)` 的 Loading 上（升级安装后服务器地址失效就是这条死路）。
        // 登录页上有企业端切换器，用户可以改地址自救；网络恢复后重进即恢复登录态。
        console.error('[auth] checkUser failed:', e);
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
      <div className={cn('flex fixed flex-col h-screen top-0 bottom-0 right-0 left-0 z-50 bg-white dark:bg-card items-center justify-center')}>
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
