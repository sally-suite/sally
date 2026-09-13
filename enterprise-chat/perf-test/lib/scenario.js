import { group, sleep } from 'k6';
import { check } from 'k6';
import {
  login, ensureUser, initSidebar, chatProxyStream, saveSession, upsertMessages, newSessionId, metrics,
} from '../lib/client.js';

/**
 * 场景参数 — 由各场景文件覆盖后调用 makeScenario()
 *   name        场景名（Word/PPT/Excel/Outlook）
 *   agentRegex  agent 名称匹配（可被 __ENV.AGENT_XXX 覆盖）
 *   prompts     每轮迭代随机抽取的用户指令（模拟真实对话）
 */
export function makeOptions({ vus, duration, ramp }) {
  return {
    scenarios: {
      main: {
        executor: 'ramping-vus',
        startVUs: 0,
        stages: [
          { duration: ramp || '30s', target: vus },
          { duration: duration || '3m', target: vus },
          { duration: '20s', target: 0 },
        ],
        gracefulRampDown: '10s',
      },
    },
    thresholds: {
      chat_proxy_first_byte_ms: ['p(95)<8000'],
      chat_proxy_duration_ms: ['p(95)<120000'],
      api_errors: ['rate<0.05'],
    },
    // SSE 长连接：整体超时交给各请求 timeout 控制
    discardResponseBodies: false,
  };
}

export function runScenario({ name, agentRegex, prompts }) {
  // 多用户模式：EMAIL_PREFIX=k6user USER_COUNT=50 → 每个 VU 使用
  // k6user{1..USER_COUNT}@EMAIL_DOMAIN 中的一个账号（按 VU 取模分配）；
  // 未设置 EMAIL_PREFIX 时退回单账号（EMAIL）。
  const multi = __ENV.EMAIL_PREFIX;
  const email = multi
    ? `${multi}${((__VU - 1) % Number(__ENV.USER_COUNT || 50)) + 1}@${__ENV.EMAIL_DOMAIN || 'k6.local'}`
    : __ENV.EMAIL;
  const password = __ENV.PASSWORD;
  const model = __ENV.MODEL;
  const provider = __ENV.PROVIDER;
  const agentEnvKey = 'AGENT_' + name.toUpperCase();

  group(`${name}: setup`, () => {
    if (!globalThis.__token) {
      globalThis.__token = multi
        ? ensureUser(email, password)
        : login(email, password);
      globalThis.__email = email;
    }
    if (!globalThis.__sidebar) {
      globalThis.__sidebar = initSidebar(
        globalThis.__token,
        __ENV[agentEnvKey] || agentRegex
      );
      check(globalThis.__sidebar, {
        'sidebar init ok': (s) => s.models && s.tools,
      });
    }
  });

  const token = globalThis.__token;
  const prompt = prompts[Math.floor(Math.random() * prompts.length)];
  const sessionId = newSessionId();

  group(`${name}: session`, () => {
    const s = saveSession(token, sessionId, prompt);
    check(s, { 'save_session ok': (x) => x.ok });
  });

  group(`${name}: chat`, () => {
    const res = chatProxyStream(token, {
      agent: globalThis.__sidebar.agentId,
      model, provider, sessionId,
      maxTokens: Number(__ENV.MAX_TOKENS || 512),
      messages: [{ role: 'user', content: prompt }],
    });
    check(res, { 'chat ok': (r) => r.ok });
  });

  group(`${name}: history`, () => {
    const r = upsertMessages(token, sessionId, prompt, 'k6 stub answer');
    check(r, { 'upsert ok': (x) => x.ok });
  });

  // 模拟用户阅读回复的停留时间
  sleep(Number(__ENV.THINK_TIME || 3));
}
