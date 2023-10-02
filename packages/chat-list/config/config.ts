import sheetApi from '@api/sheet';

const USER_LICENSE_KEY = 'sheet-chat-license-key';

export function setUserConfig(key: string, value: any) {
  window.sessionStorage.setItem(key, JSON.stringify(value));
  return sheetApi.saveUserProperty(key, JSON.stringify(value));
}

export async function getUserConfig(key: string) {
  const cache = window.sessionStorage.getItem(key);
  if (cache) {
    return JSON.parse(cache);
  }

  const config: string = await sheetApi.getUserProperty(key);
  if (config) {
    window.sessionStorage.setItem(key, config);
  }
  return config ? JSON.parse(config) : null;
}

export interface IConnectionConfig {
  username: string;
  password: string;
  url: string;
}

export const setLicenseConfig = (value: any) => {
  return sheetApi.saveUserProperty(USER_LICENSE_KEY, JSON.stringify(value));
};

export const getLicenseConfig = async () => {
  const result = await sheetApi.getUserProperty(USER_LICENSE_KEY);
  if (result) {
    return JSON.parse(result);
  }
  return null;
};
