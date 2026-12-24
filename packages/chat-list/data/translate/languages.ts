import { ILangItem } from "chat-list/types/translate";
import i18n from 'chat-list/locales/i18n';

export const LANGUAGE_MAP: ILangItem[] = [
  { text: 'Detect Language', value: '' },
  { text: 'Select Language', value: 'none' },

  // 核心语言
  { text: 'English', value: 'en' },
  { text: 'Chinese (Simplified)', value: 'zh-CN' },
  { text: 'Chinese (Traditional)', value: 'zh-TW' },
  { text: 'Japanese', value: 'ja' },
  { text: 'Korean', value: 'ko' },
  { text: 'French', value: 'fr' },
  { text: 'German', value: 'de' },
  { text: 'Spanish', value: 'es' },
  { text: 'Portuguese', value: 'pt' },
  { text: 'Russian', value: 'ru' },

  // 扩展市场
  { text: 'Arabic', value: 'ar' },
  { text: 'Hindi', value: 'hi' },
  { text: 'Turkish', value: 'tr' },
  { text: 'Vietnamese', value: 'vi' },
  { text: 'Thai', value: 'th' },
  { text: 'Indonesian', value: 'id' },
  { text: 'Italian', value: 'it' },
  { text: 'Dutch', value: 'nl' },
  { text: 'Polish', value: 'pl' },
  { text: 'Ukrainian', value: 'uk' }
] as { text: string, value: string }[];




export const TRANSLATE_STYLE = [
  {
    label: 'Formal',
    value: 'formal',
  },
  // {
  //   label: 'Informal',
  //   value: 'informal',
  // },
  // {
  //   label: 'Professional',
  //   value: 'professional',
  // },
  // {
  //   label: 'Literary',
  //   value: 'literary',
  // },
  {
    label: 'Humorous',
    value: 'humorous',
  },
  // {
  //   label: 'Serious',
  //   value: 'serious',
  // },
  // {
  //   label: 'Emotional',
  //   value: 'emotional',
  // },
  {
    label: 'Warm',
    value: 'warm',
  },
  {
    label: 'Casual',
    value: 'casual',
  },
  {
    label: 'Straightforward',
    value: 'straightforward',
  },
  // {
  //   label: 'Stern',
  //   value: 'stern',
  // },
  // {
  //   label: 'Witty',
  //   value: 'witty',
  // },
  {
    label: 'Kindly',
    value: 'kindly',
  },
  // {
  //   label: 'Neutral',
  //   value: 'neutral',
  // },
  {
    label: 'Confident',
    value: 'confident',
  },
  // {
  //   label: 'Imperative',
  //   value: 'imperative',
  // }
] as { label: string, value: string }[];


export const getLanguage = (value: string) => {
  const lang = LANGUAGE_MAP.find(item => item.value === value);
  return lang?.text || value;
};

/** localStorage key for the default translate target of the selection toolbar. */
const TRANSLATE_TARGET_STORAGE_KEY = 'chat-list-translate-target';

/**
 * Default target language for selection "Translate": prefer the language the
 * user last picked in the submenu; fall back to the current UI language when
 * there is no record (or the UI language has changed). UI language codes
 * (zh-CN, ja, ...) map directly into LANGUAGE_MAP; en-US maps to en.
 */
export const getDefaultTranslateTarget = () => {
  const uiLang = i18n.resolvedLanguage || 'en-US';
  try {
    const saved = JSON.parse(localStorage.getItem(TRANSLATE_TARGET_STORAGE_KEY) || 'null');
    if (saved?.ui === uiLang && LANGUAGE_MAP.some(item => item.value === saved.target)) {
      return saved.target;
    }
  } catch {
    // No record or parse failure: follow the current UI language
  }
  return LANGUAGE_MAP.find(item => item.value === uiLang)?.value || 'en';
};

/** Persist the user's chosen translate target together with the UI language; after a UI language switch, fall back to following the UI language. */
export const setDefaultTranslateTarget = (value: string) => {
  try {
    localStorage.setItem(TRANSLATE_TARGET_STORAGE_KEY, JSON.stringify({
      ui: i18n.resolvedLanguage || 'en-US',
      target: value,
    }));
  } catch {
    // Storage unavailable (e.g. private mode): ignore, keep this translation working
  }
};
