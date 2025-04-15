import openaiLogo from 'chat-list/assets/img/openai.png';
import deepseekLogo from 'chat-list/assets/img/deepseek.png';
import claudeLogo from 'chat-list/assets/img/claude.png';

export const VersionModelMapping: { [x: string]: string[] } = {
    'chrome': ['gpt-4o-mini', 'gpt-4o', 'deepseek-chat', 'claude-3.5-haiku'],
    'excel': ['gpt-4o-mini', 'gpt-4o', 'deepseek-chat', 'claude-3.5-haiku'],
    'powerpoint': ['gpt-4o-mini', 'gpt-4o', 'deepseek-chat', 'claude-3.5-haiku'],
    'outlook': ['gpt-4o-mini', 'gpt-4o', 'deepseek-chat', 'claude-3.5-haiku'],
    'word': ['gpt-4o-mini', 'gpt-4o', 'deepseek-chat', 'claude-3.5-haiku'],
    'trial': ['gpt-4o-mini', 'deepseek-chat', 'gpt-4.1-nano'],
    'free': ['gpt-4o-mini', 'deepseek-chat'],
    'lite': ['gpt-4o-mini', 'claude-3.5-haiku', 'deepseek-chat', 'deepseek-reasoner', 'gpt-4.1-nano', 'gpt-4.1-mini'],
    'basic': ['gpt-4o-mini', 'gpt-4o', 'deepseek-chat', 'deepseek-reasoner', 'claude-3.5-haiku', 'gpt-4.1-nano', 'gpt-4.1-mini', 'gpt-4.1'],
    'standard': ['gpt-4o-mini', 'gpt-4o', 'o1-mini', 'o3-mini', 'deepseek-chat', 'deepseek-reasoner', 'claude-3.5-haiku', 'gpt-4.1-nano', 'gpt-4.1-mini', 'gpt-4.1'],
    'pro': ['gpt-4o-mini', 'gpt-4o', 'o1-mini', 'o3-mini', 'claude-3.5-sonnet', 'claude-3.7-sonnet', 'deepseek-chat', 'deepseek-reasoner', 'claude-3.5-haiku', 'gpt-4.1-nano', 'gpt-4.1-mini', 'gpt-4.1'],
    'flex': []
}


export const ModelTip: any = {
    'gpt-4o-mini': ['TRIAL'],
    'deepseek-chat': ['TRIAL'],
    'claude-3.5-haiku': ['LITE+'],
    'deepseek-reasoner': ['LITE+'],
    'gpt-4.1': ['STANDARD+'],
    'gpt-4.1-mini': ['LITE+'],
    'gpt-4.1-nano': ['TRIAL'],
    'gpt-4o': ['STANDARD+'],
    'o1-mini': ['STANDARD+'],
    'o3-mini': ['STANDARD+'],
    'claude-3.5-sonnet': ['PRO'],
    'claude-3.7-sonnet': ['PRO'],
}

// export const ModelTip: any = {
//     'gpt-4o-mini': ['TRIAL', 'Fast+'],
//     'deepseek-chat': ['TRIAL', 'Fast+'],
//     'claude-3.5-haiku': ['LITE+', 'Fast'],
//     'deepseek-reasoner': ['LITE+', 'Slow'],
//     'gpt-4.1': ['STANDARD+', ' Fast'],
//     'gpt-4.1-mini': ['LITE+', 'Fast+'],
//     'gpt-4.1-nano': ['TRIAL', 'Fast+'],
//     'gpt-4o': ['STANDARD+', ' Fast'],
//     'o1-mini': ['STANDARD+', 'Slow'],
//     'o3-mini': ['STANDARD+', 'Slow'],
//     'claude-3.5-sonnet': ['PRO', 'Slow'],
//     'claude-3.7-sonnet': ['PRO', 'Slow'],
// }

export const ModelIcon: any = {
    'gpt-4o-mini': openaiLogo,
    'deepseek-chat': deepseekLogo,
    'gpt-4o': openaiLogo,
    'gpt-4.1': openaiLogo,
    'gpt-4.1-mini': openaiLogo,
    'gpt-4.1-nano': openaiLogo,
    'o1-mini': openaiLogo,
    'o3-mini': openaiLogo,
    'claude-3.5-sonnet': claudeLogo,
    'claude-3.7-sonnet': claudeLogo,
    'claude-3.5-haiku': claudeLogo,
    'deepseek-reasoner': deepseekLogo,
}


export const IsSupportSystemRoleModel = (model = '') => {
    const name = model.toLowerCase();
    if (name.includes('o1') || name.includes('o3') || name.includes('deepseek-reasoner')) {
        return false;
    }
    return true;
}


export const IsSupportToolCallModel = (model = '') => {
    const name = model.toLowerCase();
    if (name.includes('gpt') || name.includes('claude')) {
        return true;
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
        id: 'mistral',
        name: 'Mistral',
        baseUrl: 'https://api.mistral.ai/v1',
        siteUrl: 'https://mistral.ai//',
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
export const MAX_TOKENS = 1000;