/**
 * side（侧边栏插件）userContext 装配。
 */
import userApi from '@api/user';
import { getLicenseConfig, getToken, getTokenExpireTime, setToken } from 'chat-list/local/local';
import { login } from 'chat-list/service/auth';
import { createUserProvider } from 'chat-list/store/user-core/create-user-provider';

const { UserContext, UserProvider } = createUserProvider({
  fallback: () => null,
  checkUserState: async (core) => {
    const checkToken = async (token: string) => {
      if (!token) {
        return false;
      }
      const time = await getTokenExpireTime();
      if (Date.now() > time) {
        return false;
      }
      return true;
    };

    // check token first
    // if token not exist, check if license key exist
    // if have license key, request new token
    // if not have license key, show license form
    // if token exist, use api request to check token is expire
    // if return 401, check license key, use key to create new token
    // if no license key, show form to let user input license key
    // if license is expire, show dialog
    try {
      core.setLoading(true);
      const token = await getToken();
      const check = await checkToken(token);
      if (!check) {
        const licenseKey = getLicenseConfig();
        if (licenseKey) {
          const token = await login(licenseKey);
          setToken(token);
        } else {
          core.patchUser({ isAuthenticated: false });
          return;
        }
      }
      const userState = await userApi.checkUser();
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
    } catch (e) {
      if (e.code == 401) {
        core.setUser({
          id: 1,
          email: 'test@test.com',
          state: 'free',
          username: 'test',
          isAuthenticated: true,
        });
      }
    } finally {
      core.setLoading(false);
    }
  },
});

export { UserContext, UserProvider };
