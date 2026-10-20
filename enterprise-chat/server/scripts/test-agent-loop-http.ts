/**
 * HTTP integration tests for /api/agent-loop/* (JWT + session ownership).
 *
 * Prerequisites: enterprise server reachable (e.g. docker compose).
 *
 *   cd enterprise-chat && docker compose up -d --wait
 *   cd server && npm run test:agent-loop:http
 *
 * Env:
 *   BASE_URL          default http://localhost:3000
 *   ADMIN_EMAIL       default admin@example.com
 *   ADMIN_PASSWORD    required (or set in enterprise-chat/.env)
 *   SKIP_RUN_SSE      set "1" to skip live /run SSE test (faster, less coverage)
 */
import { config } from 'dotenv';
import path from 'path';
import { randomUUID } from 'node:crypto';

config({ path: path.resolve(__dirname, '../../.env') });
config({ path: path.resolve(__dirname, '../.env.local') });

const BASE_URL = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@example.com').toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const SKIP_RUN_SSE = process.env.SKIP_RUN_SSE === '1';

function fail(msg: string): never {
  console.error(`[agent-loop-http] FAIL: ${msg}`);
  process.exit(1);
}

function ok(msg: string): void {
  console.log(`[agent-loop-http] OK: ${msg}`);
}

async function jsonFetch(
  urlPath: string,
  init: RequestInit & { token?: string } = {},
): Promise<{ status: number; body: any }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  const res = await fetch(`${BASE_URL}${urlPath}`, { ...init, headers });
  let body: any = null;
  const text = await res.text();
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { status: res.status, body };
}

async function login(email: string, password: string): Promise<string> {
  const { status, body } = await jsonFetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  if (status !== 200 || body?.code !== 0 || !body?.data) {
    fail(`login ${email} → ${status} ${JSON.stringify(body)}`);
  }
  return body.data as string;
}

async function register(email: string, password: string): Promise<void> {
  const { status, body } = await jsonFetch('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, name: 'integration-test' }),
  });
  if (status === 200 && body?.code === 0) return;
  if (status === 409) return;
  fail(`register ${email} → ${status} ${JSON.stringify(body)}`);
}

async function ensureHealth(): Promise<void> {
  const res = await fetch(`${BASE_URL}/health`);
  if (!res.ok) fail(`/health → ${res.status}`);
  ok(`health ${BASE_URL}/health`);
}

async function testUnauthorized(): Promise<void> {
  const { status } = await jsonFetch('/api/agent-loop/cancel', {
    method: 'POST',
    body: JSON.stringify({ sessionId: 'any' }),
  });
  if (status !== 401) fail(`cancel without auth expected 401, got ${status}`);
  ok('cancel without JWT → 401');
}

async function saveSession(token: string, sessionId: string): Promise<void> {
  const { status, body } = await jsonFetch('/api/history/save_session', {
    method: 'POST',
    token,
    body: JSON.stringify({
      id: sessionId,
      agent: 'sally',
      model: 'test',
      messages: [],
      memory: [],
      projectId: 0,
    }),
  });
  if (status !== 200 || body?.code !== 0) {
    fail(`save_session → ${status} ${JSON.stringify(body)}`);
  }
}

async function testCrossUserOnPersistedSession(tokenA: string, tokenB: string, sessionId: string): Promise<void> {
  await saveSession(tokenA, sessionId);

  const cancel = await jsonFetch('/api/agent-loop/cancel', {
    method: 'POST',
    token: tokenB,
    body: JSON.stringify({ sessionId }),
  });
  if (cancel.status !== 403) {
    fail(`user B cancel on A session expected 403, got ${cancel.status} ${JSON.stringify(cancel.body)}`);
  }

  const trace = await jsonFetch(`/api/agent-loop/trace?sessionId=${encodeURIComponent(sessionId)}`, {
    method: 'GET',
    token: tokenB,
  });
  if (trace.status !== 403) {
    fail(`user B trace expected 403, got ${trace.status}`);
  }

  const respond = await jsonFetch('/api/agent-loop/respond', {
    method: 'POST',
    token: tokenB,
    body: JSON.stringify({
      sessionId,
      runId: randomUUID(),
      callId: 'call-1',
      content: 'noop',
    }),
  });
  if (respond.status !== 403) {
    fail(`user B respond expected 403, got ${respond.status}`);
  }

  ok('cross-user cancel / trace / respond on persisted session → 403');
}

/** Read SSE until `event: run` and return runId; then abort the stream. */
async function startRunUntilRunId(token: string, sessionId: string): Promise<string> {
  const controller = new AbortController();
  const res = await fetch(`${BASE_URL}/api/agent-loop/run`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      sessionId,
      messages: [{ role: 'user', content: 'integration ping (no real task)' }],
      projectId: 0,
      maxSteps: 1,
      tools: [],
    }),
    signal: controller.signal,
  });
  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => '');
    fail(`/agent-loop/run → ${res.status} ${text.slice(0, 500)}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  let runId: string | undefined;
  const deadline = Date.now() + 45_000;

  try {
    while (Date.now() < deadline) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const blocks = buf.split('\n\n');
      buf = blocks.pop() ?? '';
      for (const block of blocks) {
        const lines = block.split('\n');
        let eventName = '';
        for (const line of lines) {
          if (line.startsWith('event:')) eventName = line.slice(6).trim();
          if (line.startsWith('data:') && eventName === 'run') {
            try {
              const data = JSON.parse(line.slice(5).trim());
              if (data?.runId) runId = data.runId;
            } catch {
              /* ignore */
            }
          }
        }
        if (runId) break;
      }
      if (runId) break;
    }
  } finally {
    controller.abort();
    reader.cancel().catch(() => {});
  }

  if (!runId) fail('did not receive SSE event: run with runId within 45s');
  ok(`SSE /run announced runId=${runId}`);
  return runId;
}

async function testLiveRunOwnership(tokenA: string, tokenB: string, sessionId: string): Promise<void> {
  const runId = await startRunUntilRunId(tokenA, sessionId);

  const cancelB = await jsonFetch('/api/agent-loop/cancel', {
    method: 'POST',
    token: tokenB,
    body: JSON.stringify({ sessionId }),
  });
  if (cancelB.status !== 403 && cancelB.body?.code !== 403) {
    fail(`user B cancel during A run expected 403, got ${cancelB.status}`);
  }

  const respondB = await jsonFetch('/api/agent-loop/respond', {
    method: 'POST',
    token: tokenB,
    body: JSON.stringify({ sessionId, runId, callId: 'x', content: 'hack' }),
  });
  if (respondB.status !== 403) {
    fail(`user B respond on A run expected 403, got ${respondB.status}`);
  }

  const cancelA = await jsonFetch('/api/agent-loop/cancel', {
    method: 'POST',
    token: tokenA,
    body: JSON.stringify({ sessionId }),
  });
  if (cancelA.body?.code !== 0 && cancelA.body?.code !== 1) {
    fail(`user A cancel expected code 0|1, got ${JSON.stringify(cancelA.body)}`);
  }

  ok('live run: B blocked, A can cancel');
}

async function main(): Promise<void> {
  if (!ADMIN_PASSWORD) {
    fail('set ADMIN_PASSWORD (or enterprise-chat/.env) for integration login');
  }

  await ensureHealth();
  await testUnauthorized();

  const suffix = randomUUID().slice(0, 8);
  const emailA = `itest-a-${suffix}@example.com`;
  const emailB = `itest-b-${suffix}@example.com`;
  const password = `Test-${suffix}!`;

  await register(emailA, password);
  await register(emailB, password);
  const tokenA = await login(emailA, password);
  const tokenB = await login(emailB, password);
  ok(`users ${emailA} / ${emailB} ready`);

  const sessionId = `itest-session-${suffix}`;
  await testCrossUserOnPersistedSession(tokenA, tokenB, sessionId);

  if (!SKIP_RUN_SSE) {
    const liveSessionId = `itest-live-${suffix}`;
    await saveSession(tokenA, liveSessionId);
    await testLiveRunOwnership(tokenA, tokenB, liveSessionId);
  } else {
    ok('SKIP_RUN_SSE=1 — skipped live /run SSE test');
  }

  // Sanity: admin can still log in
  await login(ADMIN_EMAIL, ADMIN_PASSWORD);
  ok(`admin login ${ADMIN_EMAIL}`);

  console.log('[agent-loop-http] All integration checks passed.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
