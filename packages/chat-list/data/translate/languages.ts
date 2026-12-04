import { ILangItem } from "chat-list/types/translate";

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
