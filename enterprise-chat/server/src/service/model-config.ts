import ModelConfig, { ModelConfigModel } from '../models/model_configs';
import type { BuildModelParams } from '../llm/model-config';

/**
 * Global model-config service.
 *
 * Priority when building the final request params in /api/chat_proxy:
 *   locked=true  → admin config forcibly overrides everything
 *   locked=false → client-sent params win, admin config fills the gaps,
 *                  and max_tokens is clamped to the admin cap.
 * Fallback: built-in defaults (0.7 / 8000 / false / 'medium').
 */

const configCache = new Map<string, { data: ModelConfigModel | null; expiresAt: number }>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

export const getGlobalModelConfig = async (
    provider: string,
    model: string
): Promise<ModelConfigModel | null> => {
    const cacheKey = `${provider}/${model}`;
    const cached = configCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
        return cached.data;
    }

    const config = await ModelConfig.findOne({ where: { provider, model } });
    configCache.set(cacheKey, { data: config ?? null, expiresAt: Date.now() + CACHE_TTL });
    return config;
};

export const resetModelConfigCache = (provider?: string, model?: string) => {
    if (provider && model) {
        configCache.delete(`${provider}/${model}`);
    } else {
        configCache.clear();
    }
};

/**
 * Self-hosted compatibility flag for a model.
 *
 * When true, /api/chat_proxy must:
 *  1. not send vendor-specific parameters (enable_thinking / thinking_budget
 *     etc.) — self-hosted OpenAI-compatible servers (vLLM / sglang) reject
 *     unknown fields with 400;
 *  2. strip non-standard fields (reasoning_content etc.) from the message
 *     history before forwarding upstream.
 */
export const isSelfHostedCompat = async (
    provider: string,
    model: string
): Promise<boolean> => {
    const config = await getGlobalModelConfig(provider, model);
    return config?.self_hosted_compat === true;
};

/**
 * Strip non-standard fields from message history. Official APIs ignore them,
 * but self-hosted servers (vLLM / sglang) validate strictly and return 400.
 */
export const sanitizeMessagesForSelfHosted = (messages: any[] = []): any[] =>
    messages.map((m) => {
        if (m?.role !== 'assistant') return m;
        const { reasoning_content, reasoning, ...rest } = m;
        if (reasoning_content === undefined && reasoning === undefined) return m;
        return rest;
    });

const BUILT_IN_DEFAULTS: Required<BuildModelParams> = {
    temperature: 0.7,
    max_tokens: 8000,
    enable_thinking: false,
    reasoning_effort: 'medium',
};

const clamp = (value: number, min: number, max: number) =>
    Math.min(Math.max(value, min), max);

/**
 * Merge admin global config with client-sent params.
 */
export const mergeModelParams = (
    globalConfig: ModelConfigModel | null,
    clientParams: BuildModelParams
): Required<BuildModelParams> => {
    const admin = {
        temperature: globalConfig?.temperature ?? BUILT_IN_DEFAULTS.temperature,
        max_tokens: globalConfig?.max_tokens ?? BUILT_IN_DEFAULTS.max_tokens,
        enable_thinking: globalConfig?.enable_thinking ?? BUILT_IN_DEFAULTS.enable_thinking,
        reasoning_effort: globalConfig?.reasoning_effort ?? BUILT_IN_DEFAULTS.reasoning_effort,
    };

    // Admin locked: user-side params are ignored entirely.
    if (globalConfig?.locked) {
        return admin;
    }

    const maxTokensCap = admin.max_tokens;
    const client = {
        temperature: Number.isFinite(Number(clientParams.temperature))
            ? clamp(Number(clientParams.temperature), 0, 2)
            : admin.temperature,
        max_tokens: Number.isFinite(Number(clientParams.max_tokens))
            ? Math.min(Math.floor(Number(clientParams.max_tokens)), maxTokensCap)
            : admin.max_tokens,
        enable_thinking: typeof clientParams.enable_thinking === 'boolean'
            ? clientParams.enable_thinking
            : admin.enable_thinking,
        reasoning_effort: clientParams.reasoning_effort || admin.reasoning_effort,
    };

    return client;
};

/**
 * Convenience helper for /api/chat_proxy: fetch the global config and merge.
 */
export const getEffectiveModelParams = async (
    provider: string,
    model: string,
    clientParams: BuildModelParams
): Promise<Required<BuildModelParams>> => {
    const globalConfig = await getGlobalModelConfig(provider, model);
    return mergeModelParams(globalConfig, clientParams);
};
