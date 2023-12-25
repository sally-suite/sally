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
  loading: boolean;
  gpt4limit: number;
  gpt3limit: number;
  setGpt3limit: (limit: number) => void;
  setGpt4limit: (limit: number) => void;
  setUserState: (user: Partial<IUserState>) => void;
  gptFreelimit: number;
  setGptFreelimit: (limit: number) => void;
}

export interface IUserState {
  id: number;
  username: string;
  email: string;
  image?: string;
  state: 'free' | 'paid';
  order: string;
  version: 'standard' | 'pro';
  gpt: 0 | 1;
  exp: number;
  gptLimit: number;
  noApiKey: boolean;
  interval?: 'year' | 'month';
  // Is sign up
  isAuthenticated?: boolean;
}

export interface IApiLimit {
  gpt3Count: number;
  gpt4Count: number;
  freeCount: number;
  lastResetTimestamp: Date;
}