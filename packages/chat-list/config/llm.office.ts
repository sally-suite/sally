<<<<<<< HEAD
import i18n from 'chat-list/locales/i18n'
=======
import i18n from "chat-list/locales/i18n";

>>>>>>> main
export const MODEL_LIST = [
    {
        value: 'gpt-4o-mini',
        name: 'GPT-4o-mini',
    },
    {
        value: 'gpt-5-mini',
        name: 'GPT-5-mini',
    },
    {
        value: 'deepseek-chat',
        name: 'DEEPSEAK-V3'
    },
    {
        value: 'gpt-4o',
        name: 'GPT-4o'
    },
    {
        value: 'gpt-5',
        name: 'GPT-5'
    },
    {
        value: 'gemini-2.5-flash',
        name: 'Gemini-2.5-flash',
    },
    {
        value: 'gemini-3-pro',
        name: 'Gemini-3-PRO'
    },
    {
        value: 'deepseek-reasoner',
        name: 'DEEPSEAK-R1'
    },
    {
        value: 'claude-haiku-4.5',
        name: 'CLAUDE-haiku-4.5'
    },
    {
        value: 'claude-sonnet-4.5',
        name: 'CLAUDE-sonnet-4.5'
    }
];

export const VISION_MODEL_LIST = [
    // {
    //     value: 'gemini-pro-vision',
    //     name: 'GEMINI PRO VISION'
    // },
    // {
    //     value: 'gpt-4-vision-preview',
    //     name: 'GPT-4 VISION'
    // },
    // {
    //     value: 'glm-4v',
    //     name: 'GLM-4V'
    // }, 
    {
        value: 'gpt-4o-mini',
        name: 'GPT-4o-mini',
    },
    {
        value: 'gpt-4o',
        name: 'GPT-4o'
    },
    {
        value: 'gpt-5',
        name: 'GPT-5'
    },
    // {
    //     value: 'gpt-4o-mini',
    //     name: 'GPT-4o-mini'
    // },
];

// 中文和英文模式是deepseek-chat
let defaultModel = 'gpt-4o-mini';
if (i18n.resolvedLanguage === 'zh-CN' || i18n.resolvedLanguage === 'zh-TW' || i18n.resolvedLanguage === 'en-US') {
    defaultModel = 'deepseek-chat';
}
export const DEFAULT_MODEL = defaultModel;
export const DEFAULT_VISION_MODEL = 'gpt-4o-mini';

export default VISION_MODEL_LIST;