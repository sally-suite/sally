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
  setUser: (user: IUserState) => void;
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