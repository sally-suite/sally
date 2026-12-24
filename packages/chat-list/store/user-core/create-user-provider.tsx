/**
 * userContext 工厂 —— 消除 7 份 userContext 变体的重复壳子（Provider、context、
 * 通用 actions），平台只提供认证流程等差异配置。
 *
 * 各平台变体（userContext.tsx / .desk / .enter / .office / .wps / .side / .chat）
 * 通过 createUserProvider(config) 得到 { UserContext, UserProvider }，导出名不变。
 */
import React, { createContext, useCallback, useLayoutEffect, useMemo, useState } from 'react';
import userApi from '@api/user';
import { setLicenseConfig, setToken } from 'chat-list/local/local';
import { IUserContextState, IUserMonthlyQuota, IUserState } from 'chat-list/types/user';
import EricPromo from 'chat-list/components/eric-promo';
import { resetUserStore, useUserStore } from './user-store';

/** 提供给平台认证流程的 store 访问器与通用 action */
export interface UserCore {
  getUser: () => IUserState;
  setUser: (user: IUserState) => void;
  patchUser: (patch: Partial<IUserState>) => void;
  setPoints: (points: number) => void;
  setLoading: (loading: boolean) => void;
  setOpenLogin: (open: boolean) => void;
  setMonthlyQuota: (quota: IUserMonthlyQuota | undefined) => void;
  updatePoints: () => Promise<void>;
  updateMonthlyQuota: () => Promise<void>;
}

export interface UserProviderConfig {
  /** 初始 user（desk 为 {}；其余为 null） */
  initialUser?: IUserState;
  /** !user 时的占位渲染（enter 返回 Loading 节点；其余缺省返回 null） */
  fallback?: () => React.ReactNode;
  /** 是否渲染 EricPromo（base / enter / office / wps） */
  promo?: boolean;
  /** 平台认证检查（挂载时调用一次） */
  checkUserState: (core: UserCore) => Promise<void>;
  /** 平台授权登录；null 表示不在 context 暴露 checkLicense（enter） */
  checkLicense?: ((core: UserCore, licenseKey: string) => Promise<void>) | null;
  /** 平台退出登录；null 表示不在 context 暴露 signOut（chat） */
  signOut?: ((core: UserCore) => Promise<void>) | null;
  /** 平台额外 context 字段（如 desk 的 checkLicenseOnline） */
  extend?: (core: UserCore) => Record<string, any>;
}

export interface DefaultCheckLicenseOptions {
  /** 是否写入 gptLimit（base / office / wps） */
  gptLimit?: boolean;
  /** 失败时标记未登录（desk） */
  markUnauthenticatedOnError?: boolean;
}

/** 默认授权登录流程：licenseKey → token → checkUser → 写入用户态 */
export async function defaultCheckLicense(core: UserCore, licenseKey: string, opts: DefaultCheckLicenseOptions = {}): Promise<void> {
  try {
    core.setLoading(true);
    const token = await userApi.login(licenseKey);
    setToken(token);
    await setLicenseConfig(licenseKey || '');
    const userState = await userApi.checkUser();
    const { state, email, version, exp, gptLimit, interval, type, points } = userState;
    core.patchUser({
      type,
      email,
      state,
      version,
      exp,
      ...(opts.gptLimit ? { gptLimit } : {}),
      interval,
      username: email.split('@')[0],
      isAuthenticated: true,
    });
    core.setPoints(points);
  } catch (e) {
    console.log(e.message);
    if (opts.markUnauthenticatedOnError) {
      core.patchUser({ isAuthenticated: false });
    }
  } finally {
    core.setLoading(false);
  }
}

/** 默认退出登录：清 token / license，标记未登录并弹出登录面板 */
export async function defaultSignOut(core: UserCore): Promise<void> {
  setToken('');
  await setLicenseConfig('');
  core.patchUser({ isAuthenticated: false });
  core.setOpenLogin(true);
}

export function createUserProvider(config: UserProviderConfig) {
  const UserContext = createContext<IUserContextState>(null);

  const UserProvider = ({ children }: any) => {
    // 挂载时同步重置 store（与迁移前 useState(initialUser) 等价，首帧即可读到初始值）
    useState(() => {
      resetUserStore(config.initialUser ?? null);
      return true;
    });

    const user = useUserStore((s) => s.user);
    const points = useUserStore((s) => s.points);
    const loading = useUserStore((s) => s.loading);
    const openLogin = useUserStore((s) => s.openLogin);
    const monthlyQuota = useUserStore((s) => s.monthlyQuota);

    const core = useMemo<UserCore>(() => ({
      getUser: () => useUserStore.getState().user,
      setUser: (u) => useUserStore.setState({ user: u }),
      patchUser: (patch) => useUserStore.setState((s) => ({
        user: { ...(s.user || {}), ...patch } as IUserState,
      })),
      setPoints: (p) => useUserStore.setState({ points: p }),
      setLoading: (l) => useUserStore.setState({ loading: l }),
      setOpenLogin: (o) => useUserStore.setState({ openLogin: o }),
      setMonthlyQuota: (q) => useUserStore.setState({ monthlyQuota: q }),
      updatePoints: async () => {
        try {
          const p = await userApi.getPoints();
          if (typeof p !== 'undefined') {
            useUserStore.setState({ points: p });
          }
        } catch (e) {
          console.log(e);
        }
      },
      updateMonthlyQuota: async () => {
        try {
          const q = await userApi.getMonthlyQuota();
          if (q) {
            useUserStore.setState({ monthlyQuota: q });
          }
        } catch (e) {
          console.log(e);
        }
      },
    }), []);

    const checkUserState = useCallback(() => config.checkUserState(core), [core]);
    const checkLicense = useCallback((licenseKey: string): Promise<void> => {
      if (config.checkLicense === null) return Promise.resolve();
      if (config.checkLicense) return config.checkLicense(core, licenseKey);
      return defaultCheckLicense(core, licenseKey);
    }, [core]);
    const signOut = useCallback((): Promise<void> => {
      if (config.signOut === null) return Promise.resolve();
      if (config.signOut) return config.signOut(core);
      return defaultSignOut(core);
    }, [core]);
    const setUserState = useCallback(async (state: Partial<IUserState> = {}) => {
      core.patchUser(state);
    }, [core]);
    const setOpenLogin = useCallback((open: boolean) => core.setOpenLogin(open), [core]);
    const updatePoints = useCallback(() => core.updatePoints(), [core]);
    const updateMonthlyQuota = useCallback(() => core.updateMonthlyQuota(), [core]);

    useLayoutEffect(() => {
      checkUserState();
    }, []);

    if (!user) {
      return config.fallback ? <>{config.fallback()}</> : null;
    }

    const value: any = {
      loading,
      user,
      setUserState,
      points,
      updatePoints,
      openLogin,
      setOpenLogin,
      checkUserState,
      updateMonthlyQuota,
      monthlyQuota,
      ...(config.checkLicense === null ? {} : { checkLicense }),
      ...(config.signOut === null ? {} : { signOut }),
      ...(config.extend ? config.extend(core) : {}),
    };

    return (
      <UserContext.Provider value={value}>
        {children}
        {config.promo && <EricPromo loading={loading} user={user} points={points} />}
      </UserContext.Provider>
    );
  };

  return { UserContext, UserProvider };
}
