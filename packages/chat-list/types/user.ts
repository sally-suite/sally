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
  limit: number;
  setUser: (user: IUserState) => void;
  setLimit: (limit: number) => void;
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
}