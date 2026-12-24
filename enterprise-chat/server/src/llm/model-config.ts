/**
 * 模型参数配置
 * 根据 provider 和 model 构建不同的 API 请求参数
 * 各模型供应商对 enable_thinking 等参数的处理方式不同，在此统一处理
 *
 * reasoning_effort 可选值: off | low | medium | high
 * 各平台映射表:
 * | 平台        | API格式             | 开启思考参数          | 思考深度参数           | 深度等级映射                                      |
 * |------------|-------------------|-------------------|-------------------|----------------------------------------------|
 * | OpenAI     | OpenAI Responses  | reasoning.effort  | reasoning.effort  | low→low, medium→medium, high→high            |
 * | OpenRouter | OpenAI Compatible | reasoning         | reasoning.effort  | low→low, medium→medium, high→high            |
 * | DeepSeek   | Chat Completions  | thinking.type     | reasoning_effort  | low→high, medium→high, high→high, high→max   |
 * | Moonshot   | Chat Completions  | thinking.type     | ❌ 无 effort      | 仅 enabled/disabled                           |
 * | Aliyun     | OpenAI Compatible | enable_thinking   | thinking_budget   | token预算 (默认低/中/高对应不同预算值)               |
 * | Zhipu/GLM  | Chat Completions  | thinking.type     | reasoning_effort  | low/medium/high                               |
 * | Mistral    | Chat Completions  | reasoning_effort  | reasoning_effort  | low/medium/high (OpenAI兼容)                   |
 * | Anthropic  | Messages API      | thinking          | budget_tokens     | token预算                                      |
 * | Gemini     | Generative AI     | thinkingConfig    | thinkingBudget    | token预算                                      |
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
        budget_tokens?: number;
    };
    thinkingConfig?: Record<string, any>;
    thinkingBudget?: number;
    enable_thinking?: boolean;
    thinking_budget?: number;
    budget_tokens?: number;
    [key: string]: any;
}

export interface BuildModelParams {
    temperature?: number;
    max_tokens?: number;
    enable_thinking?: boolean;
    reasoning_effort?: string;
}

/**
 * enable_thinking 为 false → 不传任何思考参数
 * enable_thinking 为 true → 根据 reasoning_effort 决定思考级别
 *   - reasoning_effort 为 'off' → 关闭思考
 *   - reasoning_effort 为空 → 默认 'medium'
 */
function isThinkingEnabled(enable_thinking: boolean | undefined, reasoning_effort: string | undefined): boolean {
    if (!enable_thinking) return false;
    if (reasoning_effort === 'off') return false;
    return true;
}

function getEffort(reasoning_effort: string | undefined, defaultEffort = 'medium'): string {
    return reasoning_effort || defaultEffort;
}

/**
 * 根据 provider 和 model 构建 API 请求参数
 * opts.selfHostedCompat: 私有部署兼容模式 — 剥离各厂商专有的思考参数
 * (enable_thinking / thinking_budget / reasoning / thinking 等)，仅保留
 * OpenAI 标准字段。vLLM / sglang 等对未知字段严格校验并返回 400。
 */
export const buildModelOptions = (
    provider: string,
    model: string,
    params: BuildModelParams,
    opts?: { selfHostedCompat?: boolean }
): ModelBuildOptions => {
    const { temperature, max_tokens, enable_thinking = false, reasoning_effort } = params;

    const options = buildProviderOptions(provider, model, { temperature, max_tokens, enable_thinking, reasoning_effort });

    // 私有部署兼容模式：剥离厂商专有的思考参数，仅保留 OpenAI 标准字段
    if (opts?.selfHostedCompat) {
        const { enable_thinking: _et, thinking_budget: _tb, reasoning: _r, thinking: _t, reasoning_effort: _re, thinkingConfig: _tc, thinkingBudget: _tb2, ...standard } = options;
        return standard;
    }

    return options;
};

function buildProviderOptions(
    provider: string,
    model: string,
    params: { temperature?: number; max_tokens?: number; enable_thinking: boolean; reasoning_effort?: string }
): ModelBuildOptions {
    const { temperature, max_tokens, enable_thinking, reasoning_effort } = params;

    switch (provider) {
        case 'openai':
        case 'openrouter':
            return buildOpenAIOptions(model, { temperature, max_tokens, enable_thinking, reasoning_effort });
        case 'deepseek':
        case 'xiaomi':
            return buildDeepSeekOptions(model, { temperature, max_tokens, enable_thinking, reasoning_effort });
        case 'moonshot':
            return buildMoonshotOptions(model, { temperature, max_tokens, enable_thinking, reasoning_effort });
        case 'siliconflow':
            return buildSiliconFlowOptions(model, { temperature, max_tokens, enable_thinking, reasoning_effort });
        case 'aliyun':
            return buildAliyunOptions(model, { temperature, max_tokens, enable_thinking, reasoning_effort });
        case 'zhipu':
        case 'zai':
            return buildZhipuOptions(model, { temperature, max_tokens, enable_thinking, reasoning_effort });
        case 'mistral':
            return buildMistralOptions(model, { temperature, max_tokens, enable_thinking, reasoning_effort });
        case 'anthropic':
            return buildAnthropicOptions(model, { temperature, max_tokens, enable_thinking, reasoning_effort });
        case 'gemini':
            return buildGeminiOptions(model, { temperature, max_tokens, enable_thinking, reasoning_effort });
        case 'minimax':
        case 'ollama':
        default:
            return buildDefaultOptions(model, { temperature, max_tokens, enable_thinking, reasoning_effort });
    }
};

/**
 * 默认参数构建（兜底）
 */
function buildDefaultOptions(model: string, params: BuildModelParams): ModelBuildOptions {
    const { temperature, max_tokens, enable_thinking, reasoning_effort } = params;
    const options: ModelBuildOptions = {
        temperature,
        max_tokens,
    };
    if (isThinkingEnabled(enable_thinking, reasoning_effort)) {
        options.enable_thinking = true;
        const effort = getEffort(reasoning_effort);
        if (effort && effort !== 'off') {
            options.reasoning_effort = effort;
        }
    }
    return options;
}

/**
 * OpenAI / OpenRouter 参数构建
 * - API 格式: OpenAI Responses API (reasoning.effort)
 * - 开启思考参数: reasoning.effort
 * - 思考深度: reasoning.effort
 * - 封闭支持: low / medium / high
 * - OpenRouter 额外支持: none / minimal / low / medium / high / xhigh / max
 */
function buildOpenAIOptions(model: string, params: BuildModelParams): ModelBuildOptions {
    const { temperature, max_tokens, enable_thinking, reasoning_effort } = params;

    if (model.includes('o3') || model.includes('o1')) {
        // o1/o3 系列默认启用思考，使用 reasoning_effort
        const effort = isThinkingEnabled(enable_thinking, reasoning_effort) ? getEffort(reasoning_effort, 'medium') : 'low';
        return {
            temperature: model.includes('o3') ? 0.7 : 1,
            max_completion_tokens: max_tokens,
            reasoning: {
                effort: (effort && effort !== 'off') ? effort : 'low',
            },
        };
    }

    if (model.includes('gpt-5')) {
        const options: ModelBuildOptions = {
            temperature: 1,
            max_completion_tokens: max_tokens,
        };
        if (isThinkingEnabled(enable_thinking, reasoning_effort)) {
            const effort = getEffort(reasoning_effort);
            options.reasoning = {
                effort,
            };
        }
        return options;
    }

    // gpt-4 系列没有 reasoning_effort
    if (model.includes('gpt-4') || model.includes('gpt-4o') || model.includes('gpt-4.1')) {
        return {
            temperature: 1,
            max_completion_tokens: max_tokens,
        };
    }

    // 其他模型
    const options: ModelBuildOptions = {
        temperature,
        max_tokens,
    };
    if (isThinkingEnabled(enable_thinking, reasoning_effort)) {
        const effort = getEffort(reasoning_effort);
        options.reasoning = { effort };
    }
    return options;
}

/**
 * DeepSeek 参数构建
 * - API 格式: Chat Completions
 * - 开启思考参数: thinking.type = "enabled" | "disabled"
 * - 思考深度: reasoning_effort (high / max)
 * - 深度等级映射:
 *   - off → thinking.type = "disabled"
 *   - low → thinking.type = "enabled", reasoning_effort = "high"
 *   - medium → thinking.type = "enabled", reasoning_effort = "high"
 *   - high → thinking.type = "enabled", reasoning_effort = "high"
 *   - xhigh → thinking.type = "enabled", reasoning_effort = "max"
 */
function buildDeepSeekOptions(model: string, params: BuildModelParams): ModelBuildOptions {
    const { temperature, max_tokens, enable_thinking, reasoning_effort } = params;

    if (!isThinkingEnabled(enable_thinking, reasoning_effort)) {
        return {
            temperature,
            max_tokens,
            thinking: { type: "disabled" },
        };
    }

    const effort = getEffort(reasoning_effort);
    // DeepSeek 只支持 high / max，映射关系：
    const deepseekEffort = (effort === 'xhigh' || effort === 'max') ? 'max' : 'high';

    return {
        temperature,
        max_tokens,
        thinking: { type: "enabled" },
        ...(deepseekEffort ? { reasoning_effort: deepseekEffort } : {}),
    };
}

/**
 * Moonshot / Kimi 参数构建
 * - API 格式: Chat Completions
 * - 开启思考参数: thinking.type = "enabled" | "disabled"
 * - 思考深度: ❌ 不支持 effort，只有 enabled/disabled
 * - 开启 thinking 时 temperature 固定为 1
 */
function buildMoonshotOptions(model: string, params: BuildModelParams): ModelBuildOptions {
    const { max_tokens, enable_thinking, reasoning_effort } = params;
    const thinkingEnabled = isThinkingEnabled(enable_thinking, reasoning_effort);
    return {
        max_tokens,
        temperature: thinkingEnabled ? 1 : 0.6,
        thinking: { type: thinkingEnabled ? "enabled" : "disabled" },
    };
}

/**
 * SiliconFlow 参数构建
 * - 直接传 enable_thinking 参数
 */
function buildSiliconFlowOptions(model: string, params: BuildModelParams): ModelBuildOptions {
    const { temperature, max_tokens, enable_thinking, reasoning_effort } = params;
    const thinkingEnabled = isThinkingEnabled(enable_thinking, reasoning_effort);
    return {
        temperature,
        max_tokens,
        ...(thinkingEnabled ? { enable_thinking: true } : {}),
    };
}

/**
 * Aliyun / Qwen 参数构建 (DashScope)
 * - API 格式: OpenAI Compatible
 * - 开启思考参数: enable_thinking
 * - 思考深度参数: thinking_budget (token 预算)
 * - 通过 token 数量控制思考深度:
 *   - off → enable_thinking = false
 *   - low → thinking_budget = 1024
 *   - medium → thinking_budget = 2048
 *   - high → thinking_budget = 4096
 */
function buildAliyunOptions(model: string, params: BuildModelParams): ModelBuildOptions {
    const { temperature, max_tokens, enable_thinking, reasoning_effort } = params;
    const thinkingEnabled = isThinkingEnabled(enable_thinking, reasoning_effort);

    if (!thinkingEnabled) {
        return {
            temperature,
            max_tokens,
            enable_thinking: false,
        };
    }

    const effort = getEffort(reasoning_effort);
    const thinkingBudgetMap: Record<string, number> = {
        low: 1024,
        medium: 2048,
        high: 4096,
    };
    const thinking_budget = thinkingBudgetMap[effort] || 2048;

    return {
        temperature,
        max_tokens,
        enable_thinking: true,
        thinking_budget,
    };
}

/**
 * 始终思考的模型（如 glm-5.3-flash）：不支持关闭思考
 * 传 thinking.type: "disabled" 会报 400，只支持 reasoning_effort: low / high / max
 */
function isZhipuAlwaysThinkingModel(model: string): boolean {
    return /flash/.test(model);
}

/**
 * Zhipu / GLM 参数构建
 * - API 格式: Chat Completions
 * - 开启思考参数: thinking.type / thinking
 * - 思考深度: reasoning_effort (新版 GLM 推理模型支持)
 * - 深度等级: low / medium / high / xhigh
 */
function buildZhipuOptions(model: string, params: BuildModelParams): ModelBuildOptions {
    const { temperature, max_tokens, enable_thinking, reasoning_effort } = params;
    const thinkingEnabled = isThinkingEnabled(enable_thinking, reasoning_effort);

    // 始终思考模型（如 glm-5.3-flash）：不支持关闭思考，不能传 thinking.type: "disabled"
    // 只支持 reasoning_effort: low / high / max，medium 没有对应档位，向下取 low
    if (isZhipuAlwaysThinkingModel(model)) {
        const effort = (reasoning_effort || '').toLowerCase();
        return {
            temperature,
            max_tokens,
            thinking: { type: "enabled" },
            reasoning_effort: ['low', 'high', 'max'].includes(effort) ? effort : 'low',
        };
    }

    if (!thinkingEnabled) {
        return {
            temperature,
            max_tokens,
            thinking: { type: "disabled" },
        };
    }

    const effort = getEffort(reasoning_effort);
    const options: ModelBuildOptions = {
        temperature,
        max_tokens,
        thinking: { type: "enabled" },
    };

    // 部分新版 GLM 模型支持 reasoning_effort
    if (effort && effort !== 'off') {
        options.reasoning_effort = effort;
    } else {
        options.reasoning_effort = 'none';
    }

    return options;
}

/**
 * Mistral 参数构建
 * - API 格式: Chat Completions (OpenAI 兼容)
 * - 开启思考参数: reasoning_effort
 * - 思考深度: reasoning_effort
 * - 深度等级: low / medium / high
 */
function buildMistralOptions(model: string, params: BuildModelParams): ModelBuildOptions {
    const { temperature, max_tokens, enable_thinking, reasoning_effort } = params;
    const thinkingEnabled = isThinkingEnabled(enable_thinking, reasoning_effort);

    if (!thinkingEnabled) {
        return {
            temperature,
            max_tokens,
        };
    }

    const effort = getEffort(reasoning_effort);
    return {
        temperature,
        max_tokens,
        reasoning_effort: (effort && effort !== 'off') ? effort : 'low',
    };
}

/**
 * Anthropic / Claude 参数构建
 * - API 格式: Messages API (非 OpenAI 兼容)
 * - 开启思考参数: thinking.enabled
 * - 思考深度: thinking.budget_tokens (token 预算)
 * - 需要先调用 /v1/messages 获取思考预算上限
 * - 默认: off → 不传 thinking, low → budget_tokens=1024, medium=2048, high=4096
 */
function buildAnthropicOptions(model: string, params: BuildModelParams): ModelBuildOptions {
    const { temperature, max_tokens, enable_thinking, reasoning_effort } = params;
    const thinkingEnabled = isThinkingEnabled(enable_thinking, reasoning_effort);

    if (!thinkingEnabled) {
        return {
            temperature,
            max_tokens,
        };
    }

    const effort = getEffort(reasoning_effort);
    const budgetMap: Record<string, number> = {
        low: 1024,
        medium: 2048,
        high: 4096,
    };
    const budget_tokens = budgetMap[effort] || 2048;

    return {
        temperature,
        max_tokens,
        // Claude 的 thinking budget_tokens 需要大于 max_tokens
        // 这里预留一些 token 给输出
        thinking: {
            type: "enabled",
            budget_tokens: budget_tokens > (max_tokens || 2048) ? budget_tokens : (max_tokens || 2048) + 1024,
        },
    };
}

/**
 * Gemini 参数构建
 * - API 格式: Generative AI
 * - 开启思考参数: thinkingConfig
 * - 思考深度: thinkingBudget (token 预算)
 * - Gemini 2.5 系列支持
 */
function buildGeminiOptions(model: string, params: BuildModelParams): ModelBuildOptions {
    const { temperature, max_tokens, enable_thinking, reasoning_effort } = params;
    const thinkingEnabled = isThinkingEnabled(enable_thinking, reasoning_effort);

    if (!thinkingEnabled) {
        return {
            temperature,
            max_tokens,
        };
    }

    const effort = getEffort(reasoning_effort);
    const budgetMap: Record<string, number> = {
        low: 1024,
        medium: 2048,
        high: 4096,
    };
    const thinkingBudget = budgetMap[effort] || 2048;

    return {
        temperature,
        max_tokens,
        thinkingConfig: {},
        thinkingBudget,
    };
}