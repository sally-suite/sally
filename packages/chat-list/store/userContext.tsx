/**
 * 通用（office/wps 之外的默认构建）userContext 装配。
 * 工厂与共享 store 见 store/user-core/create-user-provider.tsx / user-store.ts。
 */
import userApi from '@api/user';
import { setToken } from 'chat-list/local/local';
import { createUserProvider, defaultCheckLicense } from 'chat-list/store/user-core/create-user-provider';

const { UserContext, UserProvider } = createUserProvider({
  fallback: () => null,
  promo: true,
  checkUserState: async (core) => {
    try {
      core.setLoading(true);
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
      core.patchUser({ isAuthenticated: false });
    } finally {
      core.setLoading(false);
    }
  },
  checkLicense: (core, licenseKey) => defaultCheckLicense(core, licenseKey, { gptLimit: true }),
});

export { UserContext, UserProvider };
