/**
 * office userContext 装配。
 */
import userApi from '@api/user';
import { getLicenseConfig, getToken, setToken } from 'chat-list/local/local';
import { login } from 'chat-list/service/auth';
import { createUserProvider, defaultCheckLicense } from 'chat-list/store/user-core/create-user-provider';

const { UserContext, UserProvider } = createUserProvider({
  fallback: () => null,
  promo: true,
  checkUserState: async (core) => {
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
      if (!token) {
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
      core.updateMonthlyQuota();
    } catch (e) {
      if (e.code == 401) {
        core.patchUser({ isAuthenticated: false });
      }
    } finally {
      core.setLoading(false);
    }
  },
  checkLicense: (core, licenseKey) => defaultCheckLicense(core, licenseKey, { gptLimit: true }),
});

export { UserContext, UserProvider };
