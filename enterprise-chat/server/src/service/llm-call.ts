import Session from '../models/sessions';
import SessionLlmCall from '../models/session_llm_calls';

export interface RecordLlmCallParams {
  sessionId?: string;
  email?: string;
  source?: string;
  agent?: string;
  model: string;
  provider?: string;
  request?: any;
  // String for error branches (chat-proxy passes the upstream error message);
  // object for success branches (full assistant message incl. tool_calls /
  // reasoning_content). The model's `set` hook JSON.stringifies either way.
  response?: string | Record<string, any>;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  latencyMs?: number;
  stream?: boolean;
  status?: string;
}

const MAX_INPUT_PREVIEW = 500;

/** Extract the first user message text for the lightweight session preview. */
function firstUserInput(request: any): string {
  try {
    const messages = Array.isArray(request) ? request : request?.messages;
    for (const m of messages || []) {
      if (m?.role !== 'user') continue;
      if (typeof m.content === 'string') return m.content;
      if (Array.isArray(m.content)) {
        const text = m.content.find((p: any) => p?.type === 'text')?.text;
        if (text) return text;
      }
    }
  } catch { /* ignore */ }
  return '';
}

/**
 * For non-chat sources ('writing.expand', 'review.spellCheck', ...) the client
 * generates a per-operation sessionId but never calls save_session, so lazily
 * create a lightweight `sessions` row (metadata only — no messages/memory/tree)
 * to make the operation visible in the admin session log. Chat sessions are
 * persisted by the frontend and skipped here.
 */
async function ensureLightweightSession(params: RecordLlmCallParams) {
  const { sessionId, email, source, agent, model } = params;
  if (!sessionId || !email || !source || source === 'chat') return;
  const exists = await Session.findByPk(sessionId);
  if (exists) return;
  await Session.create({
    id: sessionId,
    email,
    agent: agent || source,
    model,
    input: firstUserInput(params.request).slice(0, MAX_INPUT_PREVIEW),
    source,
  });
}

/**
 * Persist one raw LLM call (full request snapshot + response) to
 * session_llm_calls. Written for EVERY model call regardless of source so the
 * admin pages can query all calls of a session by sessionId. Never throws —
 * logging must not break the chat proxy request.
 */
export async function recordLlmCall(params: RecordLlmCallParams) {
  try {
    await SessionLlmCall.create({
      sessionId: params.sessionId || null,
      email: params.email || null,
      source: params.source || 'chat',
      agent: params.agent || null,
      model: params.model,
      provider: params.provider || null,
      request: params.request ?? null,
      response: params.response ?? null,
      promptTokens: params.promptTokens || 0,
      completionTokens: params.completionTokens || 0,
      totalTokens: params.totalTokens || (params.promptTokens || 0) + (params.completionTokens || 0),
      latencyMs: params.latencyMs,
      stream: params.stream || false,
      status: params.status || 'success',
    });
    await ensureLightweightSession(params);
  } catch (e) {
    console.error('Failed to record llm call:', e);
  }
}

/** All raw LLM calls of a session, oldest first. */
export async function getLlmCallsBySession(sessionId: string) {
  return SessionLlmCall.findAll({
    where: { sessionId },
    order: [['createdAt', 'ASC'], ['id', 'ASC']],
  });
}
