/**
 * LLM transport for the enterprise agent loop. Streams via the same
 * user_models / user_providers configuration chain as /chat_proxy.
 * @module services/agent-loop/llm
 */

import { getOpenaiInstance } from '../../service/openai';
import { getModelConfig } from '../../service/model';

/** One normalized streaming delta, in OpenAI chunk format. */
export interface LlmChunk {
  choices: { delta: { content?: string | null; reasoning_content?: string | null; tool_calls?: any[] } }[];
  usage?: any;
}

export interface LlmStreamOptions {
  provider?: string;
  model: string;
  messages: unknown[];
  tools: unknown[];
  temperature?: number;
  signal: AbortSignal;
}

function toOpenAiTool(tool: unknown): unknown {
  const t = tool as any;
  if (t && typeof t === 'object' && t.type === 'function' && t.function) return t;
  if (t && typeof t === 'object' && typeof t.name === 'string') {
    return {
      type: 'function',
      function: { name: t.name, description: t.description ?? '', parameters: t.parameters ?? { type: 'object', properties: {} } },
    };
  }
  return t;
}

export async function* streamLlm(options: LlmStreamOptions): AsyncGenerator<LlmChunk> {
  const { provider, model, messages, tools, temperature, signal } = options;
  const wireTools = (tools ?? []).map(toOpenAiTool);
  const config = await getModelConfig(provider ?? '', model);
  if (!config?.apiKey || !config?.baseUrl) {
    throw new Error(
      `no model configuration for provider "${provider ?? ''}" model "${model}": add it in admin model settings first`,
    );
  }
  const openai = await getOpenaiInstance(config.apiKey, config.baseUrl);

  const stream = await openai.chat.completions.create({
    model,
    messages: messages as any,
    ...(wireTools.length > 0 ? { tools: wireTools } : {}),
    ...(temperature !== undefined ? { temperature } : {}),
    stream: true,
    stream_options: { include_usage: true },
  } as any, { signal });

  for await (const chunk of stream as any) {
    yield chunk as LlmChunk;
  }
}
