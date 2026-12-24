/**
 * chat（网页版）userContext 装配。
 */
import userApi from '@api/user';
import { setToken } from 'chat-list/local/local';
import { createUserProvider } from 'chat-list/store/user-core/create-user-provider';

const { UserContext, UserProvider } = createUserProvider({
  fallback: () => null,
  checkUserState: async (core) => {
    try {
      core.setLoading(true);
      const userState = await userApi.checkUser();
      const { state, email, version, exp, gptLimit, interval, type, points } = userState;
      core.patchUser({
        type,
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
      core.setPoints(points);
      core.updateMonthlyQuota();
    } catch (e) {
      core.patchUser({ isAuthenticated: false });
    } finally {
      core.setLoading(false);
    }
  },
  // chat 版不提供 signOut / 自定义 checkLicense
  signOut: null,
});

export { UserContext, UserProvider };
