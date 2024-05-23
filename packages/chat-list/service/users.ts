import userApi from '@api/user';

import { getPrivacyState, setPrivacyState } from 'chat-list/local/local';

export const regist = async () => {
  const email = await userApi.getEmail();
  return await userApi.regist(email);
};

export const getUserPrivacyState = async () => {
  const state = getPrivacyState();
  if (state == 'yes') {
    return true;
  }
  // state = await userApi.getUserProperty('sheet-chat-privacy-state');
  // setPrivacyState(state);
  // return state === 'yes';
  return false;
}

export const setUserPrivacyState = async (state: string) => {
  setPrivacyState(state);
  // await userApi.setUserProperty('sheet-chat-privacy-state', state);
}