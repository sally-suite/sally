import openaiLogo from 'chat-list/assets/img/openai.png';
import deepseekLogo from 'chat-list/assets/img/deepseek.png';
import claudeLogo from 'chat-list/assets/img/claude.png';
import moonshotLogo from 'chat-list/assets/img/moonshot.png';
import geminiLogo from 'chat-list/assets/img/gemini.png';
import minimaxLogo from 'chat-list/assets/img/minimax.png';
import zhipuLogo from 'chat-list/assets/img/zhipu.png';
import qwenLogo from 'chat-list/assets/img/qwen.png';


// export const VersionModelMapping: { [x: string]: string[] } = {
//     'chrome': ['gpt-4o-mini', 'gpt-4o', 'deepseek-chat', 'claude-3.5-haiku'],
//     'excel': ['gpt-4o-mini', 'gpt-4o', 'deepseek-chat', 'claude-3.5-haiku'],
//     'powerpoint': ['gpt-4o-mini', 'gpt-4o', 'deepseek-chat', 'claude-3.5-haiku'],
//     'outlook': ['gpt-4o-mini', 'gpt-4o', 'deepseek-chat', 'claude-3.5-haiku'],
//     'word': ['gpt-4o-mini', 'gpt-4o', 'deepseek-chat', 'claude-3.5-haiku'],
//     'trial': ['gpt-4.1-mini', 'gpt-4o-mini', 'deepseek-chat', 'gpt-4.1-nano', 'kimi-k2', "gpt-5-mini", "gpt-5-nano", 'gemini-2.5-flash-image', 'gemini-3-pro-image'],
//     'free': ['gpt-4o-mini', 'deepseek-chat'],
//     'lite': ['gpt-4o-mini', 'claude-3.5-haiku', 'deepseek-chat', 'kimi-k2', 'deepseek-reasoner', 'gpt-4.1-nano', 'gpt-4.1-mini', "gpt-5-mini", "gpt-5-nano", "gemini-2.5-flash", "gemini-3-pro", 'gemini-2.5-flash-image', 'gemini-3-pro-image'],
//     'basic': ['gpt-4o-mini', 'gpt-4o', 'deepseek-chat', 'kimi-k2', 'deepseek-reasoner', 'claude-3.5-haiku', 'gpt-4.1-nano', 'gpt-4.1-mini', 'gpt-4.1', "gpt-5-mini", "gpt-5-nano", "gemini-3-pro", 'gemini-2.5-flash-image'],
//     'standard': ['gpt-4o-mini', 'gpt-4o', 'o1-mini', 'o3-mini', 'deepseek-chat', 'kimi-k2', 'deepseek-reasoner', 'claude-3.5-haiku', 'gpt-4.1-nano', 'gpt-4.1-mini', 'gpt-4.1', "gpt-5-mini", "gpt-5-nano", "gpt-5", "gemini-2.5-flash", "gemini-3-pro", 'gemini-2.5-flash-image', 'gemini-3-pro-image'],
//     'pro': ['gpt-4o-mini', 'gpt-4o', 'o1-mini', 'o3-mini', 'claude-3.5-sonnet', 'claude-3.7-sonnet', 'claude-sonnet-4', 'deepseek-chat', 'kimi-k2', 'deepseek-reasoner', 'claude-3.5-haiku', 'gpt-4.1-nano', 'gpt-4.1-mini', 'gpt-4.1', "gpt-5-mini", "gpt-5-nano", "gpt-5", "gemini-2.5-flash", "gemini-3-pro", 'gemini-2.5-flash-image', 'gemini-3-pro-image'],
//     'flex': []
// }

export const ModelTip: any = {
    'gpt-4o-mini': ['TRIAL'],
    'deepseek-chat': ['TRIAL'],
    'kimi-k2': ['TRIAL'],
    'qwen-plus': ['TRIAL'],
    'claude-3.5-haiku': ['LITE'],
    'claude-haiku-4.5': ['LITE'],
    'deepseek-reasoner': ['LITE'],
    'gemini-2.5-flash-image': ['LITE'],
    'gemini-3-pro-image': ['LITE'],
    'gpt-4.1': ['STANDARD'],
    'gpt-4.1-mini': ['TRIAL'],
    'gpt-4.1-nano': ['TRIAL'],
    'gpt-5-mini': ['TRIAL'],
    'gpt-5-nano': ['TRIAL'],
    'gpt-4o': ['STANDARD'],
    'gpt-5': ['STANDARD'],
    'o1-mini': ['STANDARD'],
    'o3-mini': ['STANDARD'],
    'gemini-2.5-flash': ['LITE'],
    'gemini-3-pro': ['LITE'],
    'claude-3.5-sonnet': ['PRO'],
    'claude-3.7-sonnet': ['PRO'],
    'claude-sonnet-4.5': ['PRO'],
}

export const ModelIcon: any = {
    'gpt-4o-mini': openaiLogo,
    'deepseek-chat': deepseekLogo,
    'kimi-k2.5': moonshotLogo,
    'glm-4.7': zhipuLogo,
    'glm-5': zhipuLogo,
    'glm-4.6v': zhipuLogo,
    "minimax-m2.1": minimaxLogo,
    "minimax-m2.5": minimaxLogo,
    'gpt-4o': openaiLogo,
    'gpt-4.1': openaiLogo,
    'gpt-4.1-mini': openaiLogo,
    'gpt-4.1-nano': openaiLogo,
    'gpt-5': openaiLogo,
    'gpt-5-mini': openaiLogo,
    'gpt-5-nano': openaiLogo,
    'o1-mini': openaiLogo,
    'o3-mini': openaiLogo,
    'claude-3.5-sonnet': claudeLogo,
    'claude-3.7-sonnet': claudeLogo,
    'claude-sonnet-4': claudeLogo,
    'claude-sonnet-4.5': claudeLogo,
    'claude-3.5-haiku': claudeLogo,
    'claude-haiku-4.5': claudeLogo,
    'deepseek-reasoner': deepseekLogo,
    'gemini-2.5-flash': geminiLogo,
    'gemini-2.5-pro': geminiLogo,
    'gemini-3-pro': geminiLogo,
    'gemini-2.5-flash-image': geminiLogo,
    'gemini-3-pro-image': geminiLogo,
    'qwen-plus': qwenLogo,
}


export const IsSupportSystemRoleModel = (model = '') => {
    const name = model.toLowerCase();
    if (name.includes('o1') || name.includes('o3') || name.includes('deepseek-reasoner')) {
        return false;
    }
    return true;
}


export const IsSupportToolCallModel = (model = '', provider = '') => {
    const name = model.toLowerCase();
    if (name == 'gpt-5') {
        return false;
    }
    if (name.includes('gpt')
        || name.includes('kimi')
        || name.includes('deepseek')
        || name.includes('minimax')
        || name.includes('glm')
        || name.includes('qwen')
    ) {
        return true;
    }
    if (!provider || provider == 'sally' || provider == 'deepseek') {
        if (name == 'deepseek-chat') {
            return true;
        }
    }

    return false;
}

export interface IProvider {
    id: string;
    name: string;
    logo?: string;
    baseUrl: string;
    siteUrl?: string;
    apiKey?: string;
}

export const Providers: IProvider[] = [

    // {
    //     id: 'anthropic',
    //     name: 'Anthropic',
    //     logo: claudeLogo,
    //     baseUrl: 'https://api.anthropic.com',
    // },
    {
        id: 'sally',
        name: 'Sally',
        baseUrl: '',
        apiKey: '',
    },
    {
        id: 'custom',
        name: 'Custom',
        baseUrl: '',
        apiKey: '',
    },
    {
        id: 'openai',
        name: 'OpenAI',
        logo: openaiLogo,
        baseUrl: 'https://api.openai.com/v1',
        siteUrl: 'https://openai.com/'
    },
    {
        id: 'openrouter',
        name: 'OpenRouter',
        baseUrl: 'https://openrouter.ai/api/v1',
        siteUrl: 'https://openrouter.ai/'
    },
    {
        id: 'siliconflow',
        name: 'SiliconFlow',
        baseUrl: 'https://api.siliconflow.cn/v1',
        siteUrl: 'https://www.siliconflow.cn/'
    },
    {
        id: 'deepseek',
        name: 'DeepSeek',
        baseUrl: 'https://api.deepseek.com',
        siteUrl: 'https://platform.deepseek.com/',
    },
    {
        id: 'moonshot',
        name: 'Moonshot',
        baseUrl: 'https://api.moonshot.cn/v1',
        siteUrl: 'https://platform.moonshot.cn/'
    },
    {
        id: 'mistral',
        name: 'Mistral',
        baseUrl: 'https://api.mistral.ai/v1',
        siteUrl: 'https://mistral.ai//',
    },
    {
        id: 'aliyun',
        name: 'Aliyun',
        baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        siteUrl: 'https://bailian.console.aliyun.com/',
    },
    // {
    //     id: 'ollama',
    //     name: 'Ollama',
    //     apiKey: 'ollama',
    //     baseUrl: 'http://127.0.0.1:11434/v1',
    //     siteUrl: '',
    // }
]

export const ProvidersMap = Providers.reduce((acc: any, cur: any) => {
    return {
        ...acc,
        [cur.id]: cur
    }
}, {})

export const TEMPERATURE = 0.7;
export const MAX_TOKENS = 8000;