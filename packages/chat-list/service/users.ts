import api from '@api';
import sheetApi from '@api/sheet';
import { getPrivacyState, setPrivacyState } from 'chat-list/local/local';

export const regist = async () => {
  const email = await sheetApi.getEmail();
  return await api.regist({
    data: {
      email,
    },
  });
};

export const getUserPrivacyState = async () => {
  let state = getPrivacyState();
  if (state == 'yes') {
    return true;
  }
  state = await sheetApi.getUserProperty('sheet-chat-privacy-state');
  setPrivacyState(state);
  return state === 'yes';
}

export const setUserPrivacyState = async (state: string) => {
  setPrivacyState(state);
  await sheetApi.saveUserProperty('sheet-chat-privacy-state', state);
}