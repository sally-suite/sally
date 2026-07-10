import openaiLogo from 'chat-list/assets/img/openai.png';
import deepseekLogo from 'chat-list/assets/img/deepseek.png';
import claudeLogo from 'chat-list/assets/img/claude.png';
import moonshotLogo from 'chat-list/assets/img/moonshot.png';
import geminiLogo from 'chat-list/assets/img/gemini.png';
import minimaxLogo from 'chat-list/assets/img/minimax.png';
import zhipuLogo from 'chat-list/assets/img/zhipu.png';
import qwenLogo from 'chat-list/assets/img/qwen.png';

export const ModelTip: any = {
    'gpt-4o-mini': ['TRIAL'],
    'deepseek-chat': ['TRIAL'],
    'deepseek-v3.2': ['TRIAL'],
    'deepseek-pro': ['TRIAL'],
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

// 按优先级排序的关键词匹配规则（靠前的优先匹配）
const ModelIconRules: { keyword: string; logo: string }[] = [
    { keyword: 'gpt', logo: openaiLogo },
    { keyword: 'o1', logo: openaiLogo },
    { keyword: 'o3', logo: openaiLogo },
    { keyword: 'deepseek', logo: deepseekLogo },
    { keyword: 'claude', logo: claudeLogo },
    { keyword: 'gemini', logo: geminiLogo },
    { keyword: 'kimi', logo: moonshotLogo },
    { keyword: 'glm', logo: zhipuLogo },
    { keyword: 'minimax', logo: minimaxLogo },
    { keyword: 'qwen', logo: qwenLogo },
];

export const getModelIcon = (modelId: string): string | undefined => {
    if (!modelId) return undefined;
    const id = modelId.toLowerCase();
    return ModelIconRules.find(({ keyword }) => id.includes(keyword))?.logo;
};

// 保留 ModelIcon 兼容旧代码（通过 Proxy 或函数方式）
export const ModelIcon: any = new Proxy({}, {
    get: (_target, prop: string) => getModelIcon(prop),
});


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
        || name.includes('mimo')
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
    buildOptions?: (model: string, params: any) => any;
}

export const buildDefaultOptions = (model: string, params: any) => {
    return {
        temperature: params.temperature,
        max_tokens: params.max_tokens,
    }
}

export const buildOpenAIOptions = (model: string, params: any) => {
    let options: any = {}
    if (model.includes('o3')) {
        options = {
            temperature: 0.7,
            max_completion_tokens: params.max_tokens,
        }
    } else if (model.includes('gpt-5')) {
        options = {
            temperature: 1,
            reasoning_effort: "low",
            max_completion_tokens: params.max_tokens,
        }
    } else if (model.includes('gpt-4')) {
        options = {
            temperature: 1,
            max_completion_tokens: params.max_tokens,
        }
    } else {
        options = {
            temperature: params.temperature,
            max_tokens: params.max_tokens,
        }
    }
    return options;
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
        buildOptions(model: string, params: any) {
            const enable_thinking = params.enable_thinking || false;
            return {
                temperature: params.temperature,
                max_tokens: params.max_tokens,
                enable_thinking
            }
        }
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
        siteUrl: 'https://openai.com/',
        buildOptions: buildOpenAIOptions
    },
    {
        id: 'openrouter',
        name: 'OpenRouter',
        baseUrl: 'https://openrouter.ai/api/v1',
        siteUrl: 'https://openrouter.ai/',
        buildOptions(model: string, params: any) {
            const opts = buildOpenAIOptions(model, params);
            return {
                ...opts,
                reasoning: {
                    effort: "low",
                    enabled: params.enable_thinking || false
                }
            }
        }

    },
    {
        id: 'siliconflow',
        name: 'SiliconFlow',
        baseUrl: 'https://api.siliconflow.cn/v1',
        siteUrl: 'https://www.siliconflow.cn/',
        buildOptions(model: string, params: any) {
            const enable_thinking = params.enable_thinking || false;
            return {
                temperature: params.temperature,
                max_tokens: params.max_tokens,
                enable_thinking
            }
        }
    },
    {
        id: 'deepseek',
        name: 'DeepSeek',
        baseUrl: 'https://api.deepseek.com',
        siteUrl: 'https://platform.deepseek.com/',
        buildOptions(model: string, params: any) {
            const enable_thinking = params.enable_thinking || false;
            return {
                temperature: params.temperature,
                max_tokens: params.max_tokens,
                thinking: { type: enable_thinking ? "enabled" : "disabled" },
            }
        }
    },
    {
        id: 'moonshot',
        name: 'Moonshot',
        baseUrl: 'https://api.moonshot.cn/v1',
        siteUrl: 'https://platform.moonshot.cn/',
        buildOptions(model: string, params: any) {
            const enable_thinking = params.enable_thinking || false;
            return {
                max_tokens: params.max_tokens,
                temperature: enable_thinking ? 1 : 0.6,
                thinking: { type: enable_thinking ? "enabled" : "disabled" },
            }
        }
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
        buildOptions(model: string, params: any) {
            const enable_thinking = params.enable_thinking || false;
            return {
                temperature: params.temperature,
                max_tokens: params.max_tokens,
                enable_thinking
            }
        }
    },
    // {
    //     id: 'xiaomi',
    //     name: 'XiaoMi',
    //     baseUrl: 'https://api.xiaomimimo.com/v1',
    //     siteUrl: 'https://platform.xiaomimimo.com/',
    //     buildOptions(model: string, params: any) {
    //         const enable_thinking = params.enable_thinking || false;
    //         return {
    //             temperature: params.temperature,
    //             max_tokens: params.max_tokens,
    //             thinking: { type: enable_thinking ? "enabled" : "disabled" },
    //         }
    //     }
    // },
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

export const buildProviderModelOptions = (provider: string, model: string, params: any) => {
    let optionsBuilder = buildDefaultOptions;
    if (provider && ProvidersMap[provider] && ProvidersMap[provider].buildOptions) {
        optionsBuilder = ProvidersMap[provider].buildOptions;
    } else if (model.includes('gpt') || model.includes('o1') || model.includes('o3')) {
        optionsBuilder = buildOpenAIOptions;
    }

    const options = optionsBuilder(model, params) as any;

    // if (params.enable_thinking) {
    //     options.enable_thinking = true;
    // }

    return options;
}