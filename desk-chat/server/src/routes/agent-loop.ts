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
import { cancelRun, isRunning, getMaxRunsPerUser, countRunningRunsByEmail, listRunningSessions, startRun, subscribe, verifyRunAccess, verifySessionAccess } from '../services/agent-loop/manager';
import { settleFrontendRequest } from '../services/agent-loop/pending';
import { listRuns, readTrace } from '../services/agent-loop/trace';
import { DEFAULT_MAX_STEPS } from '../services/agent-loop/types';
import type { AgentEvent, AgentRespondBody, AgentRunBody } from '../services/agent-loop/types';
import { resolveDefaultMaxSteps } from '../service/local-config';
import { resolveProjectRoot } from '../utils/project-root';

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
    const email = (request as any).userEmail;
    if (email) {
      body.userEmail = email;
    }
    if (body.projectId !== undefined && body.projectId !== null && email) {
      try {
        body.projectRoot = await resolveProjectRoot(Number(body.projectId));
      } catch (err: any) {
        console.warn(`[agent-loop] project root resolution failed for project ${body.projectId}: ${err?.message ?? err}`);
      }
    }

    // Default step budget when the client omits maxSteps: resolved per run
    // from ~/.Sally/config.json (user-editable) > env > built-in default.
    // Resolving here (not in the loop) keeps the start log below accurate.
    if (body.maxSteps == null) {
      body.maxSteps = await resolveDefaultMaxSteps(DEFAULT_MAX_STEPS);
    }

    // 每用户并发 run 上限（默认不限制，见 getMaxRunsPerUser）。同一会话的
    // 重复发送不受限——新 run 会取代本会话的旧 run。
    const maxRuns = getMaxRunsPerUser();
    if (maxRuns > 0 && countRunningRunsByEmail(email, body.sessionId) >= maxRuns) {
      console.warn(`[agent-loop] run rejected (concurrency limit ${maxRuns}): user=${email ?? '(anonymous)'}`);
      return reply.code(429).send({ code: 'AGENT_LOOP_CONCURRENCY_LIMIT', error: 'concurrent run limit reached' });
    }

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      // Tell reverse proxies (nginx etc.) not to buffer this stream, or the
      // browser receives every event in one burst when the run finishes.
      'X-Accel-Buffering': 'no',
      'Access-Control-Allow-Origin': '*',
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
  fastify.post('/cancel', async (request) => {
    const { sessionId } = request.body as any;
    const email = (request as any).userEmail as string | undefined;
    if (!verifySessionAccess(sessionId, email)) {
      return { code: 403, data: false, message: 'forbidden' };
    }
    const ok = cancelRun(sessionId, email);
    return { code: ok ? 0 : 1, data: ok, message: ok ? 'cancelled' : 'no live run' };
  });

  // POST /api/agent-loop/respond — frontend tool result
  fastify.post('/respond', async (request) => {
    const body = request.body as AgentRespondBody;
    if (!body?.sessionId || !body?.runId || !body?.callId) {
      return { code: 1, data: null, message: 'sessionId, runId and callId are required' };
    }
    const email = (request as any).userEmail as string | undefined;
    if (!verifySessionAccess(body.sessionId, email) || !verifyRunAccess(body.sessionId, body.runId, email)) {
      return { code: 403, data: false, message: 'forbidden' };
    }
    const settled = settleFrontendRequest(body.sessionId, body.runId, body.callId, body.content ?? '', body.isError === true);
    return { code: settled ? 0 : 1, data: settled, message: settled ? '' : 'no pending request for this callId' };
  });

  // GET /api/agent-loop/status?sessionId=... — probe for a live run
  // (re-attach decision, conversation list badges).
  fastify.get('/status', async (request) => {
    const { sessionId } = request.query as any;
    if (!sessionId) return { code: 1, data: null, message: 'sessionId is required' };
    const email = (request as any).userEmail as string | undefined;
    if (!verifySessionAccess(sessionId, email)) {
      return { code: 403, data: null, message: 'forbidden' };
    }
    return { code: 0, data: isRunning(sessionId, email), message: '' };
  });

  // GET /api/agent-loop/statuses — 当前用户全部 live runs。会话列表「运行中」
  // 标记的批量数据源：页面刷新后客户端本地状态 Map 为空，靠它恢复监控视图。
  fastify.get('/statuses', async (request) => {
    const email = (request as any).userEmail as string | undefined;
    return { code: 0, data: listRunningSessions(email), message: '' };
  });

  // GET /api/agent-loop/events?sessionId=...[&fromSeq=N] — SSE subscribe to a live run.
  // Replays the buffered events first, then streams live ones, so a client
  // returning to a conversation resumes the run mid-flight.
  // fromSeq（或 SSE 标准头 Last-Event-ID）：断线重连时只补 n 之后的事件，避免整段重放。
  fastify.get('/events', async (request, reply) => {
    const { sessionId, fromSeq } = request.query as any;
    if (!sessionId) {
      return reply.code(400).send({ error: 'sessionId is required' });
    }
    const email = (request as any).userEmail as string | undefined;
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
      'Access-Control-Allow-Origin': '*',
    });
    reply.raw.write(`event: open\ndata: ${JSON.stringify({ sessionId, fromSeq: cursor ?? 0 })}\n\n`);

    const unsubscribe = subscribe(sessionId, (event: AgentEvent) => {
      reply.raw.write(`id: ${event.seq}\nevent: agent_event\ndata: ${JSON.stringify(event)}\n\n`);
    }, { fromSeq: cursor });
    request.raw.on('close', unsubscribe);
    // The stream ends when the run settles; nothing further to end here —
    // keep-alive until the client disconnects.
  });

  // GET /api/agent-loop/trace?sessionId=...[&runId=...]
  // Without runId: list runs (newest first). With runId: replay that run's events.
  fastify.get('/trace', async (request) => {
    const { sessionId, runId } = request.query as any;
    if (!sessionId) return { code: 1, data: null, message: 'sessionId is required' };
    const email = (request as any).userEmail as string | undefined;
    if (!verifySessionAccess(sessionId, email)) {
      return { code: 403, data: null, message: 'forbidden' };
    }
    if (runId) {
      return { code: 0, data: readTrace(sessionId, runId), message: '' };
    }
    return { code: 0, data: listRuns(sessionId), message: '' };
  });
}
