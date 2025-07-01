import i18n from 'chat-list/locales/i18n'

export const MODEL_LIST = [

    // {
    //     value: 'gpt-4',
    //     name: 'GPT-4'
    // },


    {
        value: 'gpt-4o-mini',
        name: 'GPT-4o-mini'
    },
    {
        value: 'gpt-4.1-nano',
        name: 'GPT-4.1-nano'
    },
    {
        value: 'deepseek-chat',
        name: 'DEEPSEAK-V3'
    },
    {
        value: 'gpt-4.1-mini',
        name: 'GPT-4.1-mini',
    },
    {
        value: 'gpt-4o',
        name: 'GPT-4o'
    },
    {
        value: 'gpt-4.1',
        name: 'GPT-4.1'
    },
    {
        value: 'o3-mini',
        name: 'o3-mini'
    },

    {
        value: 'deepseek-reasoner',
        name: 'DEEPSEAK-R1'
    },
    {
        value: 'claude-3.5-haiku',
        name: 'CLAUDE-3.5-haiku'
    },
    {
        value: 'claude-3.5-sonnet',
        name: 'CLAUDE-3.5-sonnet'
    },
    {
        value: 'claude-3.7-sonnet',
        name: 'CLAUDE-3.7-sonnet'
    }
    // {
    //     value: 'claude-3.5-sonnet',
    //     name: 'CLAUDE-3.5'
    // }
    // {
    //     value: 'gemini-pro',
    //     name: 'GEMINI'
    // },
    // {
    //     value: 'gemini-pro-vision',
    //     name: 'GEMINI VISION'
    // },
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
        value: 'gpt-4o',
        name: 'GPT-4o'
    },
    // {
    //     value: 'gpt-4o-mini',
    //     name: 'GPT-4o-mini'
    // },
];

const lang = i18n.resolvedLanguage || 'en-US';
const MODEL_MAP: any = {
    'zh-CN': 'deepseek-chat',
    'zh-TW': 'deepseek-chat',
    'en-US': 'gpt-4o-mini'
}

export const DEFAULT_MODEL = MODEL_MAP[lang] || 'gpt-4o-mini';

export default VISION_MODEL_LIST;