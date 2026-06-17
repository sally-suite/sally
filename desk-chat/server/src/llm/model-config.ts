/**
 * 模型参数配置
 * 根据 provider 和 model 构建不同的 API 请求参数
 * 各模型供应商对 enable_thinking 等参数的处理方式不同，在此统一处理
 */

export interface ModelBuildOptions {
    temperature?: number;
    max_tokens?: number;
    max_completion_tokens?: number;
    reasoning_effort?: string;
    reasoning?: {
        effort?: string;
        enabled?: boolean;
    };
    thinking?: {
        type: "enabled" | "disabled";
    };
    enable_thinking?: boolean;
    [key: string]: any;
}

export interface BuildModelParams {
    temperature?: number;
    max_tokens?: number;
    enable_thinking?: boolean;
}

/**
 * 根据 provider 和 model 构建 API 请求参数
 */
export const buildModelOptions = (provider: string, model: string, params: BuildModelParams): ModelBuildOptions => {
    const { temperature, max_tokens, enable_thinking = false } = params;

    switch (provider) {
        case 'deepseek':
        case 'xiaomi':
            return buildDeepSeekOptions(model, { temperature, max_tokens, enable_thinking });
        case 'openrouter':
            return buildOpenRouterOptions(model, { temperature, max_tokens, enable_thinking });
        case 'moonshot':
            return buildMoonshotOptions(model, { temperature, max_tokens, enable_thinking });
        case 'siliconflow':
            return buildSiliconFlowOptions(model, { temperature, max_tokens, enable_thinking });
        case 'aliyun':
            return buildAliyunOptions(model, { temperature, max_tokens, enable_thinking });
        case 'openai':
            return buildOpenAIOptions(model, { temperature, max_tokens, enable_thinking });
        case 'zhipu':
        case 'zai':
        case 'minimax':
        case 'mistral':
        case 'ollama':
        default:
            return buildDefaultOptions(model, { temperature, max_tokens, enable_thinking });
    }
};

/**
 * 默认参数构建
 */
function buildDefaultOptions(model: string, params: BuildModelParams): ModelBuildOptions {
    const { temperature, max_tokens } = params;
    return {
        temperature,
        max_tokens,
    };
}

/**
 * OpenAI 参数构建
 * - o3 系列: 使用 max_completion_tokens, temperature 固定 0.7
 * - gpt-5 系列: 使用 max_completion_tokens, temperature 固定 1, 加 reasoning_effort
 * - gpt-4 系列: 使用 max_completion_tokens, temperature 固定 1
 * - 其他: 使用 max_tokens
 */
function buildOpenAIOptions(model: string, params: BuildModelParams): ModelBuildOptions {
    const { temperature, max_tokens } = params;

    if (model.includes('o3')) {
        return {
            temperature: 0.7,
            max_completion_tokens: max_tokens,
        };
    }

    if (model.includes('gpt-5')) {
        return {
            temperature: 1,
            reasoning_effort: "low",
            max_completion_tokens: max_tokens,
        };
    }

    if (model.includes('gpt-4')) {
        return {
            temperature: 1,
            max_completion_tokens: max_tokens,
        };
    }

    return {
        temperature,
        max_tokens,
    };
}

/**
 * DeepSeek 参数构建
 * - 使用 thinking 参数控制推理模式
 */
function buildDeepSeekOptions(model: string, params: BuildModelParams): ModelBuildOptions {
    const { temperature, max_tokens, enable_thinking } = params;
    return {
        temperature,
        max_tokens,
        thinking: { type: enable_thinking ? "enabled" : "disabled" },
    };
}

/**
 * OpenRouter 参数构建
 * - 使用 reasoning 参数控制推理模式
 */
function buildOpenRouterOptions(model: string, params: BuildModelParams): ModelBuildOptions {
    const { temperature, max_tokens, enable_thinking } = params;
    const opts = buildOpenAIOptions(model, params);
    return {
        ...opts,
        reasoning: {
            effort: "low",
            enabled: enable_thinking,
        },
    };
}

/**
 * Moonshot 参数构建
 * - 使用 thinking 参数控制推理模式
 * - 开启 thinking 时 temperature 固定为 1
 */
function buildMoonshotOptions(model: string, params: BuildModelParams): ModelBuildOptions {
    const { max_tokens, enable_thinking } = params;
    return {
        max_tokens,
        temperature: enable_thinking ? 1 : 0.6,
        thinking: { type: enable_thinking ? "enabled" : "disabled" },
    };
}

/**
 * SiliconFlow 参数构建
 * - 直接传 enable_thinking 参数
 */
function buildSiliconFlowOptions(model: string, params: BuildModelParams): ModelBuildOptions {
    const { temperature, max_tokens, enable_thinking } = params;
    return {
        temperature,
        max_tokens,
        ...(enable_thinking ? { enable_thinking: true } : {}),
    };
}

/**
 * Aliyun 参数构建
 * - 直接传 enable_thinking 参数
 */
function buildAliyunOptions(model: string, params: BuildModelParams): ModelBuildOptions {
    const { temperature, max_tokens, enable_thinking } = params;
    return {
        temperature,
        max_tokens,
        ...(enable_thinking ? { enable_thinking: true } : { enable_thinking: false }),
    };
}
