/**
 * LLM transport for the agent loop — the source Router. Every model call is
 * attributed to a model source ('local' | 'sally' | 'ent:<id>'); the router
 * resolves the id against the source registry (service/sources) and picks the
 * transport. When no sourceId is given, falls back to the legacy provider
 * heuristic (provider "sally"/"online" → sally.bot proxy, otherwise the
 * locally stored provider config). The loop never builds its own client.
 * @module services/agent-loop/llm
 */

import { getOpenaiInstance } from '../../service/openai';
import { getModelConfig } from '../../service/model';
import { proxyToSallyStream, getCachedUserState } from '../../service/online-auth';
import { resolveSource } from '../../service/sources';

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
  /** Model source to execute against; omitted → legacy provider heuristic. */
  sourceId?: string;
}

/** OpenAI function-calling tool shape (required by DeepSeek/OpenAI-compatible APIs). */
function toOpenAiTool(tool: unknown): unknown {
  const t = tool as any;
  // Already in OpenAI wire format (has type+function).
  if (t && typeof t === 'object' && t.type === 'function' && t.function) return t;
  // Our flat ToolDefinition { name, description, parameters }.
  if (t && typeof t === 'object' && typeof t.name === 'string') {
    return {
      type: 'function',
      function: { name: t.name, description: t.description ?? '', parameters: t.parameters ?? { type: 'object', properties: {} } },
    };
  }
  return t;
}

/**
 * Yield normalized chunks for one streaming completion. Throws on HTTP errors
 * so the loop can emit an `error` event instead of hanging silently.
 */
export async function* streamLlm(options: LlmStreamOptions): AsyncGenerator<LlmChunk> {
  const { provider, model, messages, tools, temperature, signal, sourceId } = options;
  const wireTools = (tools ?? []).map(toOpenAiTool);

  if (sourceId) {
    const source = await resolveSource(sourceId);
    if (!source) {
      throw new Error(`unknown model source "${sourceId}": it may have been logged out — reconnect it in settings`);
    }
    if (source.kind === 'local') {
      yield* streamViaLocalProvider({ provider: provider ?? '', model, messages, tools: wireTools, temperature, signal });
      return;
    }
    if (source.kind === 'sally') {
      yield* streamViaSallyProxy({ messages, model, tools: wireTools, temperature, signal });
      return;
    }
    yield* streamViaEnterpriseProxy({
      baseUrl: source.baseUrl.replace(/\/+$/, ''),
      token: source.credential,
      provider,
      model,
      messages,
      tools: wireTools,
      temperature,
      signal,
    });
    return;
  }

  if (provider === 'sally' || provider === 'online') {
    yield* streamViaSallyProxy({ messages, model, tools: wireTools, temperature, signal });
    return;
  }

  yield* streamViaLocalProvider({ provider: provider ?? '', model, messages, tools: wireTools, temperature, signal });
}

/** Stream via enterprise self-hosted chat_proxy (desk hybrid local tools + remote LLM). */
async function* streamViaEnterpriseProxy(opts: {
  baseUrl: string;
  token: string;
  provider?: string;
  model: string;
  messages: unknown[];
  tools: unknown[];
  temperature?: number;
  signal: AbortSignal;
}): AsyncGenerator<LlmChunk> {
  const response = await fetch(`${opts.baseUrl}/api/chat_proxy`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${opts.token}`,
    },
    body: JSON.stringify({
      messages: opts.messages,
      model: opts.model,
      provider: opts.provider,
      stream: true,
      stream_options: { include_usage: true },
      ...(opts.tools.length > 0 ? { tools: opts.tools } : {}),
      ...(opts.temperature !== undefined ? { temperature: opts.temperature } : {}),
    }),
    signal: opts.signal,
  });

  if (!response.ok || !response.body) {
    const text = await response.text().catch(() => '');
    throw new Error(`enterprise proxy error ${response.status}: ${text.slice(0, 500)}`);
  }

  let buffer = '';
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  while (true) {
    if (opts.signal.aborted) throw new Error('AbortError');
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const raw = trimmed.slice(5).trim();
      if (raw === '[DONE]') return;
      try {
        const chunk = JSON.parse(raw);
        if (chunk?.choices?.length || chunk?.usage) yield chunk as LlmChunk;
      } catch {
        /* ignore */
      }
    }
  }
}

/** Stream through the online sally.bot proxy (same path as /chat_proxy). */
async function* streamViaSallyProxy(opts: {
  messages: unknown[];
  model: string;
  tools: unknown[];
  temperature?: number;
  signal: AbortSignal;
}): AsyncGenerator<LlmChunk> {
  const userState = await getCachedUserState();
  const response = await proxyToSallyStream('/api/chat_proxy', {
    body: {
      messages: opts.messages,
      model: opts.model,
      stream: true,
      // Ask the upstream gateway to include the final usage chunk in the
      // SSE stream (OpenAI-compatible stream_options contract); without it
      // most gateways strip usage from streaming responses entirely.
      stream_options: { include_usage: true },
      ...(opts.tools.length > 0 ? { tools: opts.tools } : {}),
      ...(opts.temperature !== undefined ? { temperature: opts.temperature } : {}),
    },
    headers: {
      email: userState?.email || '',
      version: userState?.version || '',
    },
  });

  if (!response.ok || !response.body) {
    const text = await response.text().catch(() => '');
    throw new Error(`sally proxy error ${response.status}: ${text.slice(0, 500)}`);
  }

  // The proxy answers with SSE (`data: {chunk}` lines) — parse line by line.
  let buffer = '';
  for await (const piece of response.body as any) {
    if (opts.signal.aborted) throw new Error('AbortError');
    buffer += typeof piece === 'string' ? piece : Buffer.from(piece).toString('utf-8');
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const raw = trimmed.slice(5).trim();
      if (raw === '[DONE]') return;
      try {
        const chunk = JSON.parse(raw);
        if (chunk?.choices?.length || chunk?.usage) yield chunk as LlmChunk;
      } catch {
        // partial/keep-alive line — ignore
      }
    }
  }
}

/** Stream via a locally configured provider (stored apiKey/baseUrl). */
async function* streamViaLocalProvider(opts: {
  provider: string;
  model: string;
  messages: unknown[];
  tools: unknown[];
  temperature?: number;
  signal: AbortSignal;
}): AsyncGenerator<LlmChunk> {
  const config = await getModelConfig(opts.provider, opts.model);
  if (!config?.apiKey || !config?.baseUrl) {
    throw new Error(`no model configuration for provider "${opts.provider}" model "${opts.model}": add it in model settings first`);
  }
  const openai = await getOpenaiInstance(config.apiKey, config.baseUrl);

  const stream = await openai.chat.completions.create({
    model: opts.model,
    messages: opts.messages as any,
    ...(opts.tools.length > 0 ? { tools: opts.tools } : {}),
    ...(opts.temperature !== undefined ? { temperature: opts.temperature } : {}),
    stream: true,
    stream_options: { include_usage: true },
  } as any, { signal: opts.signal });

  for await (const chunk of stream as any) {
    yield chunk as LlmChunk;
  }
}
