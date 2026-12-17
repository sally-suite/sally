/**
 * 企业端（enter）userContext 装配。
 */
import React from 'react';
import userApi from '@api/user';
import { getToken, setToken } from 'chat-list/local/local';
import { pluginSsoLogin } from 'chat-list/service/plugin-sso';
import Loading from 'chat-list/components/loading';
import { cn } from 'chat-list/lib/utils';
import { createUserProvider } from 'chat-list/store/user-core/create-user-provider';

/**
 * Auth bootstrap timeout. When the server is unreachable, fetch may hang instead of
 * rejecting and the app sticks on startup loading. After timeout we treat the user
 * as logged out and show the login page (enterprise endpoint switcher can fix the URL).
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

const { UserContext, UserProvider } = createUserProvider({
  initialUser: null,
  fallback: () => (
    // Avoid a blank screen while auth state is being restored.
    <div className={cn('flex fixed flex-col h-screen top-0 bottom-0 right-0 left-0 z-50 bg-white dark:bg-card items-center justify-center')}>
      <Loading />
    </div>
  ),
  promo: true,
  checkUserState: async (core) => {
    // check token first
    // if token not exist, try the OnlyOffice plugin SSO auto login/register
    // (host editor passed user info -> POST /auth/plugin-sso -> JWT)
    // if SSO is unavailable (no plugin user info / disabled), fall back to
    // the standard flow: show the login panel via AppGate
    // if token exist, use api request to check token is expire
    // if return 401, retry plugin SSO once, else show login form
    const checkUserStateImpl = async (retrySso = false) => {
      try {
        core.setLoading(true);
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
          core.patchUser({ isAuthenticated: false });
          return;
        }

        const userState = await withTimeout(userApi.checkUser(), AUTH_CHECK_TIMEOUT, 'check-user');
        const { state, email, version, exp, interval, type, points } = userState;
        core.patchUser({
          type,
          email,
          state,
          version,
          exp,
          interval,
          username: email.split('@')[0],
          isAuthenticated: true,
        });
        if (userState.key) {
          setToken(userState.key);
        }
        core.setPoints(points);
        core.updateMonthlyQuota();
      } catch (e) {
        if (e.code == 401) {
          // Token expired/invalid: retry plugin SSO once (only on the initial
          // attempt, not on the retry itself) before falling back to login.
          if (!retrySso) {
            try {
              const ssoToken = await withTimeout(pluginSsoLogin(), AUTH_CHECK_TIMEOUT, 'plugin-sso-retry');
              if (ssoToken) {
                setToken(ssoToken);
                await checkUserStateImpl(true);
                return;
              }
            } catch (ssoError) {
              console.log('[plugin-sso] re-login failed:', ssoError);
            }
          }
          setToken('');
          core.patchUser({ isAuthenticated: false });
        } else {
          // Non-401 failures (network / 5xx / bad response): keep token locally but mark
          // unauthenticated so we leave the `if (!user)` loading spinner; login page lets
          // users switch enterprise endpoint; a later successful check restores session.
          console.error('[auth] checkUser failed:', e);
          core.patchUser({ isAuthenticated: false });
        }
      } finally {
        core.setLoading(false);
      }
    };
    await checkUserStateImpl();
  },
  // enter 不暴露 checkLicense（登录走 plugin SSO）；signOut 用默认实现
  checkLicense: null,
});

export { UserContext, UserProvider };
