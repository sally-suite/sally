export interface User {
  id: number;
  username: string;
  password: string;
  email: string;
  registrationDate: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IUserContextState {
  user: IUserState;
  points: number;
  updatePoints: () => void;
  loading: boolean;
  setUserState: (user: Partial<IUserState>) => void;
  checkLicense: (license: string) => Promise<void>;
  checkLicenseOnline: (license: string) => Promise<void>;
  openLogin: boolean;
  setOpenLogin: (open: boolean) => void;
  checkUserState: () => void;
  signOut?: () => void;
  monthlyQuota?: IUserMonthlyQuota;
  updateMonthlyQuota: () => void;
}

export interface IUserState {
  id: number;
  username: string;
  email: string;
  image?: string;
  /**
   * 1 = subscription user, 2 = points-based user
   */
  type?: 1 | 2,
  state: 'free' | 'paid';
  order?: string;
  version?: 'standard' | 'pro' | 'trial' | string;
  exp?: number;
  gptLimit?: number;
  interval?: 'year' | 'month';
  points?: number;
  // Is sign up
  isAuthenticated?: boolean;
  /** Desk hybrid: whether the Sally license is still valid (independent from local flow gate). */
  hasSallyLicense?: boolean;
  /** Desk hybrid: whether an enterprise remote session is active. */
  isRemoteAuthenticated?: boolean;
  /** License / subscription expired — show renewal prompt */
  expired?: boolean;
  key?: string;
  activationType?: 'online' | 'offline' | 'session' | 'local';
}

export interface IApiLimit {
  gpt3Count: number;
  gpt4Count: number;
  freeCount: number;
  lastResetTimestamp: Date;
}

export interface IUserMessage {
  conversationId?: string;
  senderId?: string;
  receiverId?: string;
  content: string,
  agent: string,
  email?: string,
  model: string,
  platform?: string
}

export interface IPlanTask {
  id: string;
  text: string;
  steps?: IPlanTask[]
}

export interface IPlan {
  id?: string;
  name: string;
  description?: string;
  tasks?: IPlanTask[]
}

export interface IUserMonthlyQuota {
  progress: number;
  remaining: number;
  used: number;
  quota: number;
  exp: number;
}