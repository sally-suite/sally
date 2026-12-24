/**
 * user-store —— 用户 / 积分 / 登录态等低频状态。
 *
 * 所有平台（desk / enter / office / wps / side / chat）共用同一份状态形状，
 * 平台差异（认证流程、登录方式、渲染门）由 user-core/create-user-provider 注入。
 */
import { create } from 'zustand';
import type { IUserMonthlyQuota, IUserState } from 'chat-list/types/user';

export interface UserStoreState {
  user: IUserState;
  points: number;
  loading: boolean;
  openLogin: boolean;
  monthlyQuota: IUserMonthlyQuota | undefined;
}

export const useUserStore = create<UserStoreState>()(() => ({
  user: null,
  points: 0,
  loading: true,
  openLogin: false,
  monthlyQuota: undefined,
}));

/** UserProvider 挂载时调用：按平台初始值重置（desk 传 {}，其余为 null）。 */
export function resetUserStore(initialUser: IUserState = null): void {
  useUserStore.setState({
    user: initialUser,
    points: 0,
    loading: true,
    openLogin: false,
    monthlyQuota: undefined,
  });
}
