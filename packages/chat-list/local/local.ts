const PREFIX = 'sheet-chat-state';
const PRIVACY_STATE_KEY = 'privacy-state';
const SHEET_CHAT_CHART_ENGINE = 'sheet-chat-chart-engine'
export const getStateFromLocalStore = (key: string) => {
  const result = window.localStorage.getItem(`${PREFIX}-${key}`);
  if (!result) {
    return null;
  }
  return JSON.parse(result);
};

export const setStateToLocalStore = (key: string, state = {}) => {
  const value = JSON.stringify(state);
  window.localStorage.setItem(`${PREFIX}-${key}`, value);
};

export const clearStateInLocalStore = () => {
  const store = window.localStorage;
  const len = store.length;
  for (let i = 0; i < len; i++) {
    const key = store.key(i);
    if (key.startsWith(PREFIX)) {
      store.removeItem(key);
    }
  }
};

export const setLocalStore = (key: string, value: any = {}) => {
  if (!value) {
    window.localStorage.removeItem(key);
  } else {
    window.localStorage.setItem(key, JSON.stringify(value));
  }
};

export const getLocalStore = (key: string) => {
  const value = window.localStorage.getItem(key);
  return value ? JSON.parse(value) : null;
};

export const setPrivacyState = (value: string) => {
  setLocalStore(PRIVACY_STATE_KEY, value)
}
export const getPrivacyState = (): string => {
  return getLocalStore(PRIVACY_STATE_KEY);
}

export const getChartEngine = () => {
  return getLocalStore(SHEET_CHAT_CHART_ENGINE) || 'google'
}
export const setChartEngine = (engine: 'google' | 'echarts') => {
  return setLocalStore(SHEET_CHAT_CHART_ENGINE, engine)
}