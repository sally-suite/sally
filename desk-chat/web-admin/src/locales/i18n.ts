import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { resources } from './language';

export const SUPPORTED_LANGS = ['zh-CN', 'en-US'] as const;
export const DEFAULT_LANG = 'zh-CN';
// 与聊天端（packages/chat-list/locales/i18n.ts）共用同一个 localStorage key，
// 保证 Electron 主窗口内 / ↔ /admin 整页跳转时语言不跳变。
const LANG_STORAGE_KEY = 'lang';

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    supportedLngs: SUPPORTED_LANGS,
    fallbackLng: DEFAULT_LANG,
    defaultNS: 'common',
    interpolation: {
      // react already escapes values
      escapeValue: false,
    },
    detection: {
      // 用户手动切换后缓存的语言（localStorage）优先；首次访问回退到简体中文
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: LANG_STORAGE_KEY,
      caches: ['localStorage'],
    },
  });

export default i18n;
