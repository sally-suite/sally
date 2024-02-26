// import en from './language/en/base.json'
// import zh from './language/zh/base.json'
// import es from './language/es/base.json'
// import ja from './language/ja/base.json'
// import de from './language/de/base.json'
// import fr from './language/fr/base.json'

// import func from './language/en/function.json'

import language from './language'
// import func from './language/zh/function.json'

// import enDoc from './language/en/doc.json'
// import zhDoc from './language/en/doc.json'
// import enSheet from './language/en/sheet.json'
// import zhSheet from './language/en/sheet.json'

import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'

// console.log(JSON.stringify(language, null, 2))
// the translations
// (tip move them in a JSON file and import them,
// or even better, manage them separated from your code: https://react.i18next.com/guides/multiple-translation-files)
// export const languages = {
//   en_US: {
//     name: 'English',
//     base: en,
//     function: func
//   },
//   es: {
//     name: 'Español',
//     base: es,
//   },
//   zh_CN: {
//     name: '汉语',
//     base: zh,
//   },
//   ja: {
//     name: '日本語',
//     base: ja,
//   },
//   de: {
//     name: 'Deutsch',
//     base: de,
//   },
//   fr: {
//     name: 'Français',
//     base: fr,
//   },
// }

export const languages = language;

i18n
  .use(LanguageDetector)
  .use(initReactI18next) // passes i18n down to react-i18next
  .init({
    resources: languages,
    // language to use, more information here: https://www.i18next.com/overview/configuration-options#languages-namespaces-resources
    // you can use the i18n.changeLanguage function to change the language manually: https://www.i18next.com/overview/api#changelanguage
    // if you're using a language detector, do not define the lng option
    // lng: 'en',
    ns: Object.keys(language['en']),
    defaultNS: 'base',
    fallbackLng: 'zh',
    preload: ['en', 'zh', 'es'],
    interpolation: {
      escapeValue: false // react already safes from xss
    },
    detection: {
      // order and from where user language should be detected
      order: [
        'localStorage',
        // 'querystring',
        'sessionStorage',
        'navigator',
        'htmlTag',
        'cookie',
        'path',
        'subdomain'
      ],

      // keys or params to lookup language from
      lookupQuerystring: 'locale',
      lookupCookie: 'locale',
      lookupLocalStorage: 'locale',
      lookupSessionStorage: 'locale',
      lookupFromPathIndex: 0,
      lookupFromSubdomainIndex: 0,

      // cache user language on
      caches: ['localStorage', 'sessionStorage', 'cookie'],
      excludeCacheFor: ['cimode'], // languages to not persist (cookie, localStorage)

      // optional expire and domain for set cookie
      // cookieMinutes: 10,
      // cookieDomain: 'myDomain',

      // optional htmlTag with lang attribute, the default is:
      htmlTag: document.documentElement

      // optional set cookie options, reference:[MDN Set-Cookie docs](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Set-Cookie)
      // cookieOptions: { path: '/', sameSite: 'strict' }
    }
  })

document.documentElement.lang = i18n.language

export default i18n
