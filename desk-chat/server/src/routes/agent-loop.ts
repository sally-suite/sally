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
import { cancelRun, startRun, subscribe } from '../services/agent-loop/manager';
import { settleFrontendRequest } from '../services/agent-loop/pending';
import { listRuns, readTrace } from '../services/agent-loop/trace';
import type { AgentEvent, AgentRespondBody, AgentRunBody } from '../services/agent-loop/types';

export async function agentLoopRoutes(fastify: FastifyInstance) {
  // POST /api/agent-loop/run — SSE stream of the run's events
  fastify.post('/run', async (request, reply) => {
    const body = request.body as AgentRunBody;
    if (!body?.sessionId || !Array.isArray(body.messages)) {
      return reply.code(400).send({ error: 'sessionId and messages are required' });
    }

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'Access-Control-Allow-Origin': '*',
    });

    const handle = startRun(body);
    console.log(`[agent-loop] run ${handle.runId} started: session=${body.sessionId} provider=${body.provider ?? '(default)'} model=${body.model ?? '(default)'} steps<=${body.maxSteps ?? 25}`);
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
    const ok = cancelRun(sessionId);
    return { code: ok ? 0 : 1, data: ok, message: ok ? 'cancelled' : 'no live run' };
  });

  // POST /api/agent-loop/respond — frontend tool result
  fastify.post('/respond', async (request) => {
    const body = request.body as AgentRespondBody;
    if (!body?.sessionId || !body?.runId || !body?.callId) {
      return { code: 1, data: null, message: 'sessionId, runId and callId are required' };
    }
    const settled = settleFrontendRequest(body.sessionId, body.runId, body.callId, body.content ?? '', body.isError === true);
    return { code: settled ? 0 : 1, data: settled, message: settled ? '' : 'no pending request for this callId' };
  });

  // GET /api/agent-loop/trace?sessionId=... — list runs
  fastify.get('/trace', async (request) => {
    const { sessionId } = request.query as any;
    if (!sessionId) return { code: 1, data: null, message: 'sessionId is required' };
    return { code: 0, data: listRuns(sessionId), message: '' };
  });

  // GET /api/agent-loop/trace/:runId?sessionId=... — replay one run
  fastify.get('/trace/:runId', async (request) => {
    const { runId } = request.params as any;
    const { sessionId } = request.query as any;
    if (!sessionId || !runId) {
      return { code: 1, data: null, message: 'sessionId and runId are required' };
    }
    return { code: 0, data: readTrace(sessionId, runId), message: '' };
  });
}
