import openaiLogo from 'chat-list/assets/img/openai.png';
import deepseekLogo from 'chat-list/assets/img/deepseek.png';
import claudeLogo from 'chat-list/assets/img/claude.png';
import moonshotLogo from 'chat-list/assets/img/moonshot.png';
import geminiLogo from 'chat-list/assets/img/gemini.png';
import minimaxLogo from 'chat-list/assets/img/minimax.png';
import zhipuLogo from 'chat-list/assets/img/zhipu.png';
import qwenLogo from 'chat-list/assets/img/qwen.png';
import sallyLogo from 'chat-list/assets/img/sally.png';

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

// Keyword rules for icons (earlier entries win)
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

const ProviderIconMap: Record<string, string> = {
    sally: sallyLogo,
    openai: openaiLogo,
    deepseek: deepseekLogo,
    moonshot: moonshotLogo,
    aliyun: qwenLogo,
    anthropic: claudeLogo,
    google: geminiLogo,
    gemini: geminiLogo,
    zhipu: zhipuLogo,
    minimax: minimaxLogo,
};

export const getProviderIcon = (providerId?: string): string | undefined => {
    if (!providerId) return undefined;
    const id = providerId.toLowerCase();
    if (ProviderIconMap[id]) return ProviderIconMap[id];
    return ProvidersMap[id]?.logo;
};

/** Model list icon: prefer vendor logo from model id, else provider logo. */
export const getModelListIcon = (modelId: string, provider?: string): string | undefined => {
    return getModelIcon(modelId) || getProviderIcon(provider);
};

// ModelIcon kept for legacy call sites (Proxy over getModelIcon)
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
    const { temperature, max_tokens, enable_thinking, reasoning_effort } = params;
    const options: any = {
        temperature,
        max_tokens,
    };
    if (enable_thinking && reasoning_effort && reasoning_effort !== 'off') {
        options.reasoning_effort = reasoning_effort;
    }
    return options;
}

export function isThinkingEnabled(enable_thinking: boolean | undefined, reasoning_effort: string | undefined): boolean {
    if (!enable_thinking) return false;
    if (reasoning_effort === 'off') return false;
    return true;
}

export function getEffort(reasoning_effort: string | undefined, defaultEffort = 'medium'): string {
    return reasoning_effort || defaultEffort;
}

export const buildOpenAIOptions = (model: string, params: any) => {
    const { temperature, max_tokens, enable_thinking, reasoning_effort } = params;
    const thinkingOn = isThinkingEnabled(enable_thinking, reasoning_effort);
    const effort = thinkingOn ? getEffort(reasoning_effort) : undefined;

    if (model.includes('o3') || model.includes('o1')) {
        return {
            temperature: model.includes('o3') ? 0.7 : 1,
            max_completion_tokens: max_tokens,
            reasoning: {
                effort: (effort && effort !== 'off') ? effort : 'low',
            },
        };
    }

    if (model.includes('gpt-5')) {
        const options: any = {
            temperature: 1,
            max_completion_tokens: max_tokens,
        };
        if (thinkingOn) {
            options.reasoning = { effort };
        }
        return options;
    }

    // gpt-4 family: no reasoning param
    if (model.includes('gpt-4') || model.includes('gpt-4o') || model.includes('gpt-4.1')) {
        return {
            temperature: 1,
            max_completion_tokens: max_tokens,
        };
    }

    const options: any = {
        temperature,
        max_tokens,
    };
    if (thinkingOn) {
        options.reasoning = { effort };
    }
    return options;
}


export const Providers: IProvider[] = [
    {
        id: 'sally',
        name: 'Sally',
        baseUrl: '',
        apiKey: '',
        buildOptions(model: string, params: any) {
            const enable_thinking = params.enable_thinking || false;
            const reasoning_effort = params.reasoning_effort;
            return {
                temperature: params.temperature,
                max_tokens: params.max_tokens,
                enable_thinking,
                ...(enable_thinking && reasoning_effort ? { reasoning_effort } : {}),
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
            const thinkingOn = isThinkingEnabled(params.enable_thinking, params.reasoning_effort);
            const effort = thinkingOn ? getEffort(params.reasoning_effort) : 'low';
            return {
                ...opts,
                reasoning: {
                    effort: (thinkingOn && effort && effort !== 'off') ? effort : 'low',
                    enabled: !!params.enable_thinking,
                },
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
            const thinkingOn = isThinkingEnabled(params.enable_thinking, params.reasoning_effort);
            if (!thinkingOn) {
                return {
                    temperature: params.temperature,
                    max_tokens: params.max_tokens,
                    thinking: { type: "disabled" },
                };
            }
            const effort = getEffort(params.reasoning_effort);
            // DeepSeek: low/medium → high, high/xhigh → max
            const deepseekEffort = (effort === 'max') ? 'max' : 'high';
            return {
                temperature: params.temperature,
                max_tokens: params.max_tokens,
                thinking: { type: "enabled" },
                reasoning_effort: deepseekEffort,
            }
        }
    },
    {
        id: 'moonshot',
        name: 'Moonshot',
        baseUrl: 'https://api.moonshot.cn/v1',
        siteUrl: 'https://platform.moonshot.cn/',
        buildOptions(model: string, params: any) {
            const thinkingOn = isThinkingEnabled(params.enable_thinking, params.reasoning_effort);
            return {
                max_tokens: params.max_tokens,
                temperature: thinkingOn ? 1 : 0.6,
                thinking: { type: thinkingOn ? "enabled" : "disabled" },
            }
        }
    },
    {
        id: 'mistral',
        name: 'Mistral',
        baseUrl: 'https://api.mistral.ai/v1',
        siteUrl: 'https://mistral.ai//',
        buildOptions(model: string, params: any) {
            const thinkingOn = isThinkingEnabled(params.enable_thinking, params.reasoning_effort);
            if (!thinkingOn) {
                return { temperature: params.temperature, max_tokens: params.max_tokens };
            }
            const effort = getEffort(params.reasoning_effort);
            return {
                temperature: params.temperature,
                max_tokens: params.max_tokens,
                reasoning_effort: (effort && effort !== 'off') ? effort : 'low',
            };
        },
    },
    {
        id: 'aliyun',
        name: 'Aliyun',
        baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        siteUrl: 'https://bailian.console.aliyun.com/',
        buildOptions(model: string, params: any) {
            const thinkingOn = isThinkingEnabled(params.enable_thinking, params.reasoning_effort);
            if (!thinkingOn) {
                return {
                    temperature: params.temperature,
                    max_tokens: params.max_tokens,
                    enable_thinking: false,
                };
            }
            const effort = getEffort(params.reasoning_effort);
            const budgetMap: Record<string, number> = { low: 1024, medium: 2048, high: 4096 };
            const thinking_budget = budgetMap[effort] || 2048;
            return {
                temperature: params.temperature,
                max_tokens: params.max_tokens,
                enable_thinking: true,
                thinking_budget,
            }
        }
    },
]

export const ProvidersMap = Providers.reduce((acc: any, cur: any) => {
    return {
        ...acc,
        [cur.id]: cur
    }
}, {})

export const TEMPERATURE = 0.7;
export const MAX_TOKENS = 65536;

/**
 * Per-model max output tokens (lowercase keys; prefix matching supported).
 */
const MODEL_MAX_OUTPUT_TOKENS: Record<string, number> = {
    // ===== OpenAI (GPT-5.6 flagship; gpt-5.6 aliases gpt-5.6-sol) =====
    'gpt-5.6-sol': 128000,
    'gpt-5.6-terra': 128000,
    'gpt-5.6-luna': 128000,
    // 4.x deprecated on ChatGPT/Azure — compat only
    'gpt-4.1': 32768,           // official max_output_tokens is 32768, not 64000
    'gpt-4.1-mini': 32768,
    'gpt-4.1-nano': 32768,
    'gpt-4o': 16384,
    'gpt-4o-mini': 16384,

    // ===== DeepSeek (deepseek-chat / deepseek-reasoner sunset 2026-07-24; use v4 below) =====
    'deepseek-flash': 384000,
    'deepseek-v4-flash': 384000,
    'deepseek-v4-pro': 384000,
    'deepseek-chat': 384000,       // compat alias → v4-flash non-thinking
    'deepseek-reasoner': 384000,   // compat alias → v4-flash thinking

    // ===== Zhipu GLM (GLM-5.2 flagship) =====
    'glm-5.2': 131072,
    'glm-4.5': 96000,           // docs: 96K, not 64K
    'glm-4.5-air': 96000,
    'glm-4': 4096,

    // ===== Moonshot Kimi (K3 flagship; K2 maintenance ends 2026-05-25) =====
    'kimi-k3': 131072,
    'kimi-k2.7-code': 131072,
    'kimi-k2.6': 131072,
    'kimi-k2.5': 131072,         // sunsets 2026-08-31 with moonshot-v1

    // ===== Alibaba Qwen (Qwen3.7 flagship) =====
    'qwen3.7-max': 65536,
    'qwen3.7-plus': 65536,
    'qwen3.6-flash': 65536,
    'qwen3.8-max-preview': 131072, // Token Plan only

    // ===== Anthropic Claude =====
    'claude-fable-5': 128000,
    'claude-mythos-5': 128000,   // Project Glasswing only
    'claude-opus-4-8': 128000,
    'claude-opus-4-7': 128000,
    'claude-sonnet-5': 128000,
    'claude-sonnet-4-6': 64000,
    'claude-haiku-4-5-20251001': 64000,

    // ===== Google Gemini (3.1 Pro flagship) =====
    'gemini-3.1-pro': 65536,
    'gemini-3-pro': 65536,       // same output cap as 3.1
    'gemini-3-pro-image': 65536,

    // ===== xAI Grok (4.5 flagship) =====
    'grok-4.5': 128000,          // xAI docs omit explicit cap; common hosting default
    'grok-4.3': 128000,

    // ===== Meta Llama =====
    'llama-4-maverick': 16384,   // varies by host (8K–16K); OpenRouter-style default

    // default fallback
    'default': 65536,
};

/**
 * Resolve max output tokens by model id (exact match, then longest-prefix match).
 */
export function getModelMaxTokens(modelId: string): number {
    if (!modelId) return MODEL_MAX_OUTPUT_TOKENS['default'];
    const id = modelId.toLowerCase();
    if (MODEL_MAX_OUTPUT_TOKENS[id] !== undefined) return MODEL_MAX_OUTPUT_TOKENS[id];
    const keys = Object.keys(MODEL_MAX_OUTPUT_TOKENS)
        .filter(k => k !== 'default')
        .sort((a, b) => b.length - a.length); // e.g. gpt-5-mini before gpt-5
    for (const key of keys) {
        if (id.startsWith(key)) return MODEL_MAX_OUTPUT_TOKENS[key];
    }
    return MODEL_MAX_OUTPUT_TOKENS['default'];
}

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