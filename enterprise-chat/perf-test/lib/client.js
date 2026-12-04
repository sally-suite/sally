/**
 * k6 压测共享客户端 — Sally Enterprise 服务端
 *
 * 环境变量（见 README.md）：
 *   BASE_URL      服务地址，默认 http://127.0.0.1:3000
 *   EMAIL/PASSWORD 登录账号
 *   MODEL/PROVIDER 聊天代理使用的模型
 *   AGENT_WORD / AGENT_PPT / AGENT_EXCEL / AGENT_OUTLOOK
 *                 各场景使用的 agent 名称（正则匹配 get_agents 返回的 name，
 *                 不传则取 get_agents 返回的第一个）
 *   VUS / DURATION 通过 options 传入即可
 */
import http from 'k6/http';
import { Trend, Counter, Rate } from 'k6/metrics';

const BASE_URL = (__ENV.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');

// ── 指标 ─────────────────────────────────────────────
export const metrics = {
  chatFirstByte: new Trend('chat_proxy_first_byte_ms', true),  // TTFB ≈ 首 token 时间
  chatDuration: new Trend('chat_proxy_duration_ms', true),     // 整轮回复耗时
  chatTokens: new Trend('chat_proxy_sse_chunks', false),       // SSE chunk 数（吞吐参考）
  chatErrors: new Counter('chat_proxy_errors'),
  apiDuration: new Trend('api_duration_ms', true),
  apiErrors: new Rate('api_errors'),
};

// ── 登录 ─────────────────────────────────────────────
export function login(email, password) {
  const res = http.post(`${BASE_URL}/auth/login`,
    JSON.stringify({ email, password }),
    { headers: { 'Content-Type': 'application/json' } }
  );
  if (res.status !== 200) {
    throw new Error(`login failed: ${res.status} ${res.body}`);
  }
  const body = res.json();
  // 统一响应信封 { code, data, message }：
  // data 可能直接是 token 字符串，也可能是 { token } 对象
  const data = body.data;
  const token =
    (typeof data === 'string' && data) ||
    (data && (data.token || data.accessToken)) ||
    body.token;
  if (!token) throw new Error('no token in login response: ' + res.body);
  return token;
}

/** 确保测试用户存在（多用户模式：注册 409 视为已存在），返回 token */
export function ensureUser(email, password) {
  const reg = http.post(`${BASE_URL}/auth/register`,
    JSON.stringify({ email, password, name: email.split('@')[0] }),
    { headers: { 'Content-Type': 'application/json' }, timeout: '60s' }
  );
  // 409 = 已注册，可接受；403 = 服务端关闭注册（ENABLE_REGIST），此时依赖预建账号
  if (reg.status !== 200 && reg.status !== 409) {
    throw new Error(`register failed (${reg.status}): ${reg.body}`);
  }
  return login(email, password);
}

function authHeaders(token) {
  return {
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    timeout: '180s',
  };
}

/** POST JSON 封装：统一计时与错误统计 */
export function api(token, path, payload) {
  const res = http.post(`${BASE_URL}${path}`,
    JSON.stringify(payload || {}),
    authHeaders(token)
  );
  metrics.apiDuration.add(res.timings.duration);
  const ok = res.status === 200;
  metrics.apiErrors.add(!ok);
  let body = null;
  try { body = res.json(); } catch (e) { /* ignore */ }
  return { ok, status: res.status, body };
}

// ── 侧栏初始化（四个宿主共用） ────────────────────────
export function initSidebar(token, agentNameRegex) {
  const agents = api(token, '/api/agent/get_agents');
  const models = api(token, '/api/models/get_models');
  const tools = api(token, '/api/tools/get_tools');
  const skills = api(token, '/api/user/get_skills');

  let agentId = null;
  const list = agents.body?.data || [];
  if (Array.isArray(list) && list.length) {
    let picked = null;
    if (agentNameRegex) {
      const re = new RegExp(agentNameRegex, 'i');
      picked = list.find((a) => re.test(a.name || a.agent || ''));
    }
    picked = picked || list[0];
    agentId = picked.name || picked.agent || picked.id || null;
  }
  return { agentId, models: !!models.ok, tools: !!tools.ok, skills: !!skills.ok };
}

// ── /api/chat_proxy（SSE 流式） ───────────────────────
/**
 * k6 的 http 模块不提供逐行 SSE 回调，这里以「整次请求」压测：
 *   - timings.waiting ≈ 上游首 token 延迟（TTFB）
 *   - duration = 完整回复耗时
 *   - body 里 data: 行数 ≈ SSE chunk 数
 * body 生成器由各场景传入（Word/PPT/Excel/Outlook 的消息不同）。
 */
export function chatProxyStream(token, { agent, model, provider, sessionId, messages, maxTokens }) {
  const payload = {
    messages,
    stream: true,
    temperature: 0.7,
    max_tokens: maxTokens || 1024,
    sessionId,
    agent: agent || undefined,
    model: model || undefined,
    provider: provider || undefined,
    source: 'k6-perf',
  };
  const res = http.post(`${BASE_URL}/api/chat_proxy`, JSON.stringify(payload), authHeaders(token));

  metrics.chatDuration.add(res.timings.duration);
  metrics.chatFirstByte.add(res.timings.waiting);

  const ok = res.status === 200 && typeof res.body === 'string';
  if (!ok) {
    metrics.chatErrors.add(1);
    return { ok: false, status: res.status };
  }
  const chunks = (res.body.match(/^data:/gm) || []).length;
  metrics.chatTokens.add(chunks);
  if (chunks === 0) metrics.chatErrors.add(1); // 没有任何流数据，视为异常
  return { ok: chunks > 0, chunks, body: res.body };
}

/** 会话消息落库（每轮对话会真实发生 1~2 次，纳入压测） */
export function saveSession(token, sessionId, inputText) {
  // upsert_messages 要求会话已存在（否则 404），先创建轻量会话
  return api(token, '/api/history/save_session', {
    id: sessionId,
    input: inputText,
    agent: 'k6',
    messages: [],
    memory: [],
  });
}

export function upsertMessages(token, sessionId, userText, assistantText) {
  return api(token, '/api/history/upsert_messages', {
    sessionId,
    messages: [
      { role: 'user', type: 'message', from: 'user', content: userText },
      { role: 'assistant', type: 'message', from: 'assistant', content: assistantText || 'ok' },
    ],
  });
}

export function newSessionId() {
  return `k6-${__VU}-${__ITER}-${Date.now()}`;
}

export { BASE_URL };
