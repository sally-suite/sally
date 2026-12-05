
import language from './language';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
export const languages = language;

// function getOfficeLanguageFromHostInfo(): string | undefined {
//   const params = new URLSearchParams(window.location.search);
//   const hostInfo = params.get('_host_Info');
//   if (hostInfo) {
//     const parts = hostInfo.split('$');
//     if (parts.length >= 4) {
//       return parts[3]; // zh-CN、en-US 
//     }
//   }
//   return undefined;
// }

// function normalizeLang(lang: string): string {

//   if (!lang) {
//     return 'en-US';
//   }
//   const supported = ['ar', 'de', 'en-US', 'es', 'fr', 'ja', 'ko', 'ru', 'vi', 'zh-CN', 'zh-TW'];

//   if (supported.includes(lang)) return lang;

//   const base = lang.split('-')[0];
//   if (supported.includes(base)) return base;

//   return 'en-US'; // fallback
// }

// const officeLang = getOfficeLanguageFromHostInfo();


i18n
  .use(LanguageDetector)
  .use(initReactI18next) // passes i18n down to react-i18next
  .init({
    resources: languages,

    // language to use, more information here: https://www.i18next.com/overview/configuration-options#languages-namespaces-resources
    // you can use the i18n.changeLanguage function to change the language manually: https://www.i18next.com/overview/api#changelanguage
    // if you're using a language detector, do not define the lng option
    // lng: 'en',
    ns: Object.keys(language['zh-CN']),
    defaultNS: ['base'],
    fallbackLng: 'zh-CN',
    preload: ['zh-CN'],
    interpolation: {
      escapeValue: false // react already safes from xss
    },
    detection: {
      // order and from where user language should be detected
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

document.documentElement.lang = 'zh-CN';

export default i18n;

export const getWebsiteLang = () => {
  const lang = (i18n.resolvedLanguage || 'zh-CN');
  if (lang === 'en-US') {
    return 'en'
  }
  return lang;
}