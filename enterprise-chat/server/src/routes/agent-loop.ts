/**
 * Agent-loop HTTP surface:
 * - POST /run          start a run, reply is an SSE stream of AgentEvents
 * - POST /cancel       abort the session's live run
 * - POST /respond      deliver a frontend tool result back to the loop
 * - GET  /trace        list runs of a session
 * - GET  /trace/:runId replay one run's JSONL trace
 * @module routes/agent-loop
 */

import { FastifyInstance } from 'fastify';
import { cancelRunAnywhere, countRunningRunsGlobal, getMaxRunsPerUser, isRunning, isRunningAnywhere, listRunningSessionsGlobal, startRun, subscribe, verifyRunAccess, verifySessionAccess } from '../services/agent-loop/manager';
import { assertAgentLoopSessionAccess } from '../services/agent-loop/session-access';
import { settleFrontendRequest } from '../services/agent-loop/pending';
import * as runBus from '../services/agent-loop/run-bus';
import { listRuns, readTrace } from '../services/agent-loop/trace';
import { DEFAULT_MAX_STEPS } from '../services/agent-loop/types';
import type { AgentEvent, AgentRespondBody, AgentRunBody } from '../services/agent-loop/types';
import { resolveProjectRootForUser } from '../utils/sandbox';
import { buildCorsHeaders } from '../utils/cors';
import Config from '../models/config';

/** Admin config key for the per-run step cap. */
const AGENT_MAX_STEPS_CONFIG_KEY = 'agent_max_steps';

/**
 * Admin-configured per-run step cap (web-admin Config page, stored as a plain
 * numeric string). Read straight from the Config model — one cheap query per
 * run start — so admin changes take effect immediately (the admin config route
 * writes via the raw model and does not invalidate the service-level cache).
 */
async function getAgentMaxStepsCap(): Promise<number> {
  try {
    const row = await Config.findOne({ where: { name: AGENT_MAX_STEPS_CONFIG_KEY } });
    const n = Number(row?.value);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_MAX_STEPS;
  } catch {
    return DEFAULT_MAX_STEPS;
  }
}

export async function agentLoopRoutes(fastify: FastifyInstance) {
  // POST /api/agent-loop/run — SSE stream of the run's events
  fastify.post('/run', async (request, reply) => {
    const body = request.body as AgentRunBody;
    if (!body?.sessionId || !Array.isArray(body.messages)) {
      return reply.code(400).send({ error: 'sessionId and messages are required' });
    }

    // Resolve the project directory server-side from projectId + the
    // authenticated user's email — same trust chain as /api/file/*. The
    // client never supplies paths. Best-effort: a failure just means the
    // run is limited to the ~/.Sally workspace root.
    const email = (request as any).userEmail as string | undefined;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    body.userEmail = email;
    const sessionGate = await assertAgentLoopSessionAccess(body.sessionId, email);
    if (!sessionGate.ok) {
      return reply.code(sessionGate.statusCode).send({
        code: sessionGate.statusCode,
        data: null,
        message: sessionGate.message,
      });
    }
    const projectId = body.projectId !== undefined && body.projectId !== null
      ? Number(body.projectId)
      : 0;
    try {
      body.projectRoot = await resolveProjectRootForUser(projectId, email);
    } catch (err: any) {
      const status = err?.statusCode ?? 400;
      return reply.code(status).send({
        code: status,
        data: null,
        message: err?.message ?? 'Failed to resolve project directory',
      });
    }

    // Governance: the per-run step cap is admin-configured server-side. A
    // client-requested lower budget is honored; a higher one (or an absent /
    // invalid value) is clamped to the cap. The budget prompt and the max-steps
    // wrap-up both derive from the resolved value inside the loop.
    const cap = await getAgentMaxStepsCap();
    const requestedSteps = Number(body.maxSteps);
    body.maxSteps = Math.min(
      Number.isFinite(requestedSteps) && requestedSteps > 0 ? Math.floor(requestedSteps) : cap,
      cap,
    );

    // 每用户并发 run 上限（默认不限制，见 getMaxRunsPerUser）。同一会话的
    // 重复发送不受限——新 run 会取代本会话的旧 run。
    // 多实例部署下经 run-bus 汇总全局计数（配置 REDIS_URL 时）；未配置或
    // Redis 故障时回落本实例计数（scope='local'）。
    const maxRuns = getMaxRunsPerUser();
    if (maxRuns > 0) {
      const running = await countRunningRunsGlobal(email, body.sessionId);
      if (running.byUser >= maxRuns) {
        console.warn(`[agent-loop] run rejected (concurrency limit ${maxRuns}, scope=${running.scope}, byUser=${running.byUser}): user=${email}`);
        return reply.code(429).send({ code: 'AGENT_LOOP_CONCURRENCY_LIMIT', error: 'concurrent run limit reached' });
      }
    }

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      ...buildCorsHeaders(request),
    });

    const handle = startRun(body);
    console.log(`[agent-loop] run ${handle.runId} started: session=${body.sessionId} provider=${body.provider ?? '(default)'} model=${body.model ?? '(default)'} steps<=${body.maxSteps ?? DEFAULT_MAX_STEPS}`);
    console.log(`[agent-loop] incoming pool: tools(${body.tools?.length ?? 0})=[${(body.tools ?? []).join(',')}] frontendTools(${body.frontendTools?.length ?? 0})=[${(body.frontendTools ?? []).map((t) => t.name).join(',')}]`);
    // Announce the run id so the client can correlate /respond calls.
    reply.raw.write(`event: run\ndata: ${JSON.stringify({ runId: handle.runId })}\n\n`);

    const unsubscribe = subscribe(body.sessionId, (event: AgentEvent) => {
      reply.raw.write(`event: agent_event\ndata: ${JSON.stringify(event)}\n\n`);
    });

    request.raw.on('close', unsubscribe);
    handle.promise.finally(() => {
      unsubscribe();
      reply.raw.end();
    });
  });

  // POST /api/agent-loop/cancel
  fastify.post('/cancel', async (request, reply) => {
    const { sessionId } = request.body as any;
    const email = (request as any).userEmail as string | undefined;
    if (!email) {
      return reply.code(401).send({ code: 401, data: false, message: 'Unauthorized' });
    }
    const sessionGate = await assertAgentLoopSessionAccess(sessionId, email);
    if (!sessionGate.ok) {
      return reply.code(sessionGate.statusCode).send({
        code: sessionGate.statusCode,
        data: false,
        message: sessionGate.message,
      });
    }
    if (!verifySessionAccess(sessionId, email)) {
      return reply.code(403).send({ code: 403, data: false, message: 'forbidden' });
    }
    const ok = await cancelRunAnywhere(sessionId, email);
    return { code: ok ? 0 : 1, data: ok, message: ok ? 'cancelled' : 'no live run' };
  });

  // GET /api/agent-loop/status?sessionId=... — probe for a live run
  // (re-attach decision, conversation list badges).
  fastify.get('/status', async (request, reply) => {
    const { sessionId } = request.query as any;
    if (!sessionId) {
      return reply.code(400).send({ code: 400, data: null, message: 'sessionId is required' });
    }
    const email = (request as any).userEmail as string | undefined;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const sessionGate = await assertAgentLoopSessionAccess(sessionId, email);
    if (!sessionGate.ok) {
      return reply.code(sessionGate.statusCode).send({
        code: sessionGate.statusCode,
        data: null,
        message: sessionGate.message,
      });
    }
    if (!verifySessionAccess(sessionId, email)) {
      return reply.code(403).send({ code: 403, data: null, message: 'forbidden' });
    }
    return { code: 0, data: await isRunningAnywhere(sessionId, email), message: '' };
  });

  // GET /api/agent-loop/statuses — 当前用户全部 live runs。会话列表「运行中」
  // 标记的批量数据源。多实例部署下经 run-bus 聚合全局；Redis 不可用时回落本实例。
  fastify.get('/statuses', async (request, reply) => {
    const email = (request as any).userEmail as string | undefined;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    return { code: 0, data: await listRunningSessionsGlobal(email), message: '' };
  });

  // GET /api/agent-loop/events?sessionId=...[&fromSeq=N] — SSE subscribe to a live run.
  // Replays the buffered events first, then streams live ones, so a client
  // returning to a conversation resumes the run mid-flight.
  // fromSeq（或 SSE 标准头 Last-Event-ID）：断线重连只补 n 之后的事件，避免整段重放。
  fastify.get('/events', async (request, reply) => {
    const { sessionId, fromSeq } = request.query as any;
    if (!sessionId) {
      return reply.code(400).send({ error: 'sessionId is required' });
    }
    const email = (request as any).userEmail as string | undefined;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const sessionGate = await assertAgentLoopSessionAccess(sessionId, email);
    if (!sessionGate.ok) {
      return reply.code(sessionGate.statusCode).send({
        code: sessionGate.statusCode,
        data: null,
        message: sessionGate.message,
      });
    }
    if (!verifySessionAccess(sessionId, email)) {
      return reply.code(403).send({ error: 'forbidden' });
    }
    const lastEventId = Number.parseInt(String(request.headers['last-event-id'] ?? ''), 10);
    const resumeSeq = Number.parseInt(String(fromSeq ?? ''), 10);
    const cursor = Number.isFinite(resumeSeq) ? resumeSeq
      : (Number.isFinite(lastEventId) ? lastEventId : undefined);

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      ...buildCorsHeaders(request),
    });
    reply.raw.write(`event: open\ndata: ${JSON.stringify({ sessionId, fromSeq: cursor ?? 0 })}\n\n`);

    const writeEvent = (event: AgentEvent) => {
      reply.raw.write(`id: ${event.seq}\nevent: agent_event\ndata: ${JSON.stringify(event)}\n\n`);
    };
    const isTerminal = (event: AgentEvent) =>
      event.type === 'loop.done' || event.type === 'error';
    // 跨实例补拉同样按游标过滤（Redis buffer 保留整轮事件）
    const takeAfterCursor = (event: AgentEvent) => cursor === undefined
      || typeof event.seq !== 'number'
      || event.seq > cursor;

    if (isRunning(sessionId, email).running) {
      const unsubscribe = subscribe(sessionId, writeEvent, { fromSeq: cursor });
      request.raw.on('close', unsubscribe);
      // Keep-alive until the client disconnects; the run may outlive the request.
      return;
    }

    // Multi-instance: the run lives on another instance — replay its Redis
    // buffer, then subscribe to the event channel until a terminal event.
    if (!runBus.busEnabled()) return;
    const remote = await runBus.lookupRun(sessionId, email);
    if (!remote) return; // no live run anywhere; open-only stream (client falls back to restore)
    const buffered = (await runBus.readBuffer(sessionId)).filter(takeAfterCursor);
    for (const event of buffered) writeEvent(event);
    if (buffered.some(isTerminal)) return;
    const unsubscribeBus = runBus.onEvent(sessionId, (event: AgentEvent) => {
      if (!takeAfterCursor(event)) return;
      writeEvent(event);
      if (isTerminal(event)) {
        unsubscribeBus();
        reply.raw.end();
      }
    });
    request.raw.on('close', unsubscribeBus);
  });

  // POST /api/agent-loop/respond — frontend tool result
  fastify.post('/respond', async (request, reply) => {
    const body = request.body as AgentRespondBody;
    if (!body?.sessionId || !body?.runId || !body?.callId) {
      return { code: 1, data: null, message: 'sessionId, runId and callId are required' };
    }
    const email = (request as any).userEmail as string | undefined;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const sessionGate = await assertAgentLoopSessionAccess(body.sessionId, email);
    if (!sessionGate.ok) {
      return reply.code(sessionGate.statusCode).send({
        code: sessionGate.statusCode,
        data: null,
        message: sessionGate.message,
      });
    }
    if (!verifySessionAccess(body.sessionId, email) || !verifyRunAccess(body.sessionId, body.runId, email)) {
      return reply.code(403).send({ code: 403, data: null, message: 'forbidden' });
    }
    const settled = settleFrontendRequest(body.sessionId, body.runId, body.callId, body.content ?? '', body.isError === true);
    if (settled) {
      return { code: 0, data: true, message: '' };
    }
    // Multi-instance: the pending request lives on the owner instance —
    // delegate via the run bus.
    if (runBus.busEnabled()) {
      const remote = await runBus.lookupRun(body.sessionId, email);
      if (remote && remote.runId === body.runId) {
        await runBus.requestRespond({
          sessionId: body.sessionId,
          runId: body.runId,
          callId: body.callId,
          content: body.content ?? '',
          isError: body.isError === true,
        });
        return { code: 0, data: true, message: 'delegated to owner instance' };
      }
    }
    return { code: 1, data: false, message: 'no pending request for this callId' };
  });

  // GET /api/agent-loop/trace?sessionId=...[&runId=...]
  // Without runId: list runs (newest first). With runId: replay that run's events.
  fastify.get('/trace', async (request, reply) => {
    const { sessionId, runId } = request.query as any;
    if (!sessionId) return { code: 1, data: null, message: 'sessionId is required' };
    const email = (request as any).userEmail as string | undefined;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const sessionGate = await assertAgentLoopSessionAccess(sessionId, email);
    if (!sessionGate.ok) {
      return reply.code(sessionGate.statusCode).send({
        code: sessionGate.statusCode,
        data: null,
        message: sessionGate.message,
      });
    }
    if (!verifySessionAccess(sessionId, email)) {
      return reply.code(403).send({ code: 403, data: null, message: 'forbidden' });
    }
    if (runId) {
      return { code: 0, data: readTrace(sessionId, runId), message: '' };
    }
    return { code: 0, data: listRuns(sessionId), message: '' };
  });
}
