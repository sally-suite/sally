
import language from './language';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
export const languages = language;

function getOfficeLanguageFromHostInfo(): string | undefined {
  const params = new URLSearchParams(window.location.search);
  const hostInfo = params.get('_host_Info');
  if (hostInfo) {
    const parts = hostInfo.split('$');
    if (parts.length >= 4) {
      return parts[3]; // zh-CN、en-US 
    }
  }
  return undefined;
}

function normalizeLang(lang: string, defaultLang = 'en-US'): string {
  if (!lang) return defaultLang;
  const supported = ['ar', 'de', 'en-US', 'es', 'fr', 'ja', 'ko', 'ru', 'vi', 'zh-CN', 'zh-TW'];

  if (supported.includes(lang)) return lang;

  const base = lang.split('-')[0];
  if (base === 'en') return 'en-US';
  if (base === 'zh') return lang.toLowerCase() === 'zh-tw' ? 'zh-TW' : 'zh-CN';
  if (supported.includes(base)) return base;

  return defaultLang;
}

const officeLang = getOfficeLanguageFromHostInfo();
const initialLang = normalizeLang(
  new URLSearchParams(window.location.search).get('lang') || officeLang
);


i18n
  .use(LanguageDetector)
  .use(initReactI18next) // passes i18n down to react-i18next
  .init({
    resources: languages,

    // 不要设置 lng：让 LanguageDetector 负责初始语言。
    // 否则用户通过 i18n.changeLanguage 切换语言后（配合刷新），
    // 初始化时又会被网址里的语言强制覆盖，导致语言无法修改。
    // 首次访问没有缓存时，LanguageDetector 会通过 querystring 读取网址 ?lang= 完成初始化。
    supportedLngs: ['ar', 'de', 'en-US', 'es', 'fr', 'ja', 'ko', 'ru', 'vi', 'zh-CN', 'zh-TW'],
    ns: Object.keys(language['en-US']),
    defaultNS: ['base'],
    fallbackLng: initialLang,
    preload: ['en-US', 'zh-CN'],
    interpolation: {
      escapeValue: false // react already safes from xss
    },
    detection: {
      // order and from where user language should be detected
      // 用户手动切换后缓存的语言（localStorage/sessionStorage）优先，
      // 这样才能保证 i18n.changeLanguage 的修改在刷新后仍然生效；
      // 首次访问没有缓存时，再读取网址 ?lang= 完成初始化。
      order: [
        'localStorage',
        'sessionStorage',
        'querystring',
        'navigator',
        'htmlTag',
        'cookie',
        'path',
        'subdomain'
      ],

      // keys or params to lookup language from
      lookupQuerystring: 'lang',
      lookupCookie: 'lang',
      lookupLocalStorage: 'lang',
      lookupSessionStorage: 'lang',
      lookupFromPathIndex: 0,
      lookupFromSubdomainIndex: 0,

      // cache user language on
      caches: ['localStorage', 'sessionStorage', 'cookie'],
      excludeCacheFor: ['cimode'], // languages to not persist (cookie, localStorage)
      htmlTag: document.documentElement

    }
  });

document.documentElement.lang = i18n.language;

export default i18n;

export const getWebsiteLang = () => {
  const lang = (i18n.resolvedLanguage || 'en-US');
  if (lang === 'en-US') {
    return 'en'
  }
  return lang;
}