import { FastifyInstance } from 'fastify';
import fs from 'fs/promises';
import {
  resolveProjectRootForUser,
  resolveSandboxPath,
} from '../utils/sandbox';
import { validateRealPathWithinProject } from '../utils/file-utils';
import { buildCorsHeaders } from '../utils/cors';
import {
  upsertDocumentThreadMessage,
  documentThreadKey,
  listDocumentThreadMessages,
  publishDocumentAgentStart,
  subscribeDocumentThread,
} from '../service/document-thread-hub';

async function assertDocumentFileAccess(
  projectId: number,
  filePath: string,
  email: string,
): Promise<void> {
  const root = await resolveProjectRootForUser(projectId, email);
  const resolvedPath = resolveSandboxPath(root, filePath);
  const safePath = validateRealPathWithinProject(root, resolvedPath);
  await fs.stat(safePath);
}

export async function documentThreadRoutes(fastify: FastifyInstance) {
  // GET /api/document/thread/messages?projectId=&filePath=&sinceSeq=
  fastify.get('/thread/messages', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { projectId: rawPid, filePath: rawPath, sinceSeq: rawSince } = request.query as {
      projectId?: string;
      filePath?: string;
      sinceSeq?: string;
    };
    const projectId = rawPid !== undefined && rawPid !== '' ? Number(rawPid) : NaN;
    const filePath = (rawPath || '').trim();
    const sinceSeq = rawSince ? Number(rawSince) : 0;
    if (!Number.isFinite(projectId) || !filePath) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });
    }
    try {
      await assertDocumentFileAccess(projectId, filePath, email);
    } catch {
      return reply.code(403).send({ code: 403, data: null, message: 'Forbidden' });
    }
    const key = documentThreadKey(projectId, filePath);
    const messages = await listDocumentThreadMessages(
      key,
      Number.isFinite(sinceSeq) ? sinceSeq : 0,
    );
    return { code: 0, data: { messages }, message: 'ok' };
  });

  // POST /api/document/thread/message
  fastify.post('/thread/message', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const body = request.body as {
      projectId?: number;
      filePath?: string;
      browserSessionId?: string;
      message?: Record<string, unknown>;
    };
    const projectId = body.projectId !== undefined ? Number(body.projectId) : NaN;
    const filePath = (body.filePath || '').trim();
    const browserSessionId = (body.browserSessionId || '').trim();
    const message = body.message;
    if (!Number.isFinite(projectId) || !filePath || !browserSessionId || !message) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing fields' });
    }
    try {
      await assertDocumentFileAccess(projectId, filePath, email);
    } catch {
      return reply.code(403).send({ code: 403, data: null, message: 'Forbidden' });
    }
    const key = documentThreadKey(projectId, filePath);
    const row = await upsertDocumentThreadMessage(key, {
      browserSessionId,
      authorEmail: email,
      message,
    });
    return { code: 0, data: row, message: 'ok' };
  });

  // POST /api/document/agent/start — broadcast who runs the frontend agent loop
  fastify.post('/agent/start', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const body = request.body as {
      projectId?: number;
      filePath?: string;
      executorSessionId?: string;
      messageId?: string;
    };
    const projectId = body.projectId !== undefined ? Number(body.projectId) : NaN;
    const filePath = (body.filePath || '').trim();
    const executorSessionId = (body.executorSessionId || '').trim();
    if (!Number.isFinite(projectId) || !filePath || !executorSessionId) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing fields' });
    }
    try {
      await assertDocumentFileAccess(projectId, filePath, email);
    } catch {
      return reply.code(403).send({ code: 403, data: null, message: 'Forbidden' });
    }
    const key = documentThreadKey(projectId, filePath);
    publishDocumentAgentStart(key, {
      executorSessionId,
      executorEmail: email,
      messageId: body.messageId,
      projectId,
      filePath,
    });
    return { code: 0, data: { ok: true }, message: 'ok' };
  });

  // GET /api/document/thread/events?projectId=&filePath=&token= — SSE
  fastify.get('/thread/events', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { projectId: rawPid, filePath: rawPath } = request.query as {
      projectId?: string;
      filePath?: string;
    };
    const projectId = rawPid !== undefined && rawPid !== '' ? Number(rawPid) : NaN;
    const filePath = (rawPath || '').trim();
    if (!Number.isFinite(projectId) || !filePath) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });
    }
    try {
      await assertDocumentFileAccess(projectId, filePath, email);
    } catch {
      return reply.code(403).send({ code: 403, data: null, message: 'Forbidden' });
    }

    const key = documentThreadKey(projectId, filePath);
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      ...buildCorsHeaders(request),
    });
    reply.raw.write(`event: ready\ndata: ${JSON.stringify({ ok: true })}\n\n`);

    const unsubscribe = subscribeDocumentThread(key, (event) => {
      reply.raw.write(`event: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`);
    });

    request.raw.on('close', () => {
      unsubscribe();
    });
  });
}
