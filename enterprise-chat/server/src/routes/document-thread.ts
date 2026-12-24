import { FastifyInstance } from 'fastify';
import { buildCorsHeaders } from '../utils/cors';
import {
  assertDocumentFileCapabilities,
  normalizeDocumentThreadScope,
} from '../service/document-share';
import {
  upsertDocumentThreadMessage,
  documentThreadKey,
  listDocumentThreadMessages,
  listDocumentThreadMessagesBefore,
  publishDocumentAgentStart,
  subscribeDocumentThread,
  DOCUMENT_THREAD_PAGE_LIMIT,
} from '../service/document-thread-hub';
import { notifyDocumentMentionsAsync } from '../service/mention-notify';

async function assertDocumentThreadAccess(
  projectId: number,
  filePath: string,
  email: string,
  need: 'view' | 'chat' | 'agent',
  shareToken?: string,
): Promise<void> {
  await assertDocumentFileCapabilities(projectId, filePath, email, need, shareToken);
}

export async function documentThreadRoutes(fastify: FastifyInstance) {
  // GET /api/document/thread/messages?projectId=&filePath=&sinceSeq=
  fastify.get('/thread/messages', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { projectId: rawPid, filePath: rawPath, sinceSeq: rawSince, shareToken, tail: rawTail, beforeSeq: rawBefore, limit: rawLimit } = request.query as {
      projectId?: string;
      filePath?: string;
      sinceSeq?: string;
      shareToken?: string;
      /** When set (without legacy full load), return the latest N messages. */
      tail?: string;
      /** Load messages with seq strictly less than this (older page). */
      beforeSeq?: string;
      limit?: string;
    };
    const projectId = rawPid !== undefined && rawPid !== '' ? Number(rawPid) : NaN;
    const filePath = (rawPath || '').trim();
    const sinceSeq = rawSince ? Number(rawSince) : 0;
    if (!Number.isFinite(projectId) || !filePath) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });
    }
    const scope = await normalizeDocumentThreadScope(
      projectId,
      filePath,
      shareToken?.trim(),
    );
    try {
      await assertDocumentThreadAccess(
        scope.projectId,
        scope.filePath,
        email,
        'chat',
        shareToken?.trim(),
      );
    } catch {
      return reply.code(403).send({ code: 403, data: null, message: 'Forbidden' });
    }
    const key = documentThreadKey(scope.projectId, scope.filePath);
    const tail = rawTail !== undefined && rawTail !== '' ? Number(rawTail) : NaN;
    const beforeSeq = rawBefore !== undefined && rawBefore !== '' ? Number(rawBefore) : NaN;
    const pageLimit = rawLimit !== undefined && rawLimit !== '' ? Number(rawLimit) : DOCUMENT_THREAD_PAGE_LIMIT;

    if (Number.isFinite(tail) && tail > 0) {
      const { messages, hasMore } = await listDocumentThreadMessagesBefore(
        key,
        undefined,
        Math.min(tail, 500),
      );
      return { code: 0, data: { messages, hasMore }, message: 'ok' };
    }
    if (Number.isFinite(beforeSeq) && beforeSeq > 0) {
      const { messages, hasMore } = await listDocumentThreadMessagesBefore(
        key,
        beforeSeq,
        Number.isFinite(pageLimit) ? pageLimit : DOCUMENT_THREAD_PAGE_LIMIT,
      );
      return { code: 0, data: { messages, hasMore }, message: 'ok' };
    }

    const messages = await listDocumentThreadMessages(
      key,
      Number.isFinite(sinceSeq) ? sinceSeq : 0,
    );
    return { code: 0, data: { messages, hasMore: false }, message: 'ok' };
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
      shareToken?: string;
    };
    const projectId = body.projectId !== undefined ? Number(body.projectId) : NaN;
    const filePath = (body.filePath || '').trim();
    const browserSessionId = (body.browserSessionId || '').trim();
    const message = body.message;
    if (!Number.isFinite(projectId) || !filePath || !browserSessionId || !message) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing fields' });
    }
    const scope = await normalizeDocumentThreadScope(
      projectId,
      filePath,
      body.shareToken?.trim(),
    );
    try {
      await assertDocumentThreadAccess(
        scope.projectId,
        scope.filePath,
        email,
        'chat',
        body.shareToken?.trim(),
      );
    } catch {
      return reply.code(403).send({ code: 403, data: null, message: 'Forbidden' });
    }
    const key = documentThreadKey(scope.projectId, scope.filePath);
    const row = await upsertDocumentThreadMessage(key, {
      browserSessionId,
      authorEmail: email,
      message,
    });
    // @ mention notifications (fire-and-forget; never blocks the reply)
    try {
      const mentionEmails = Array.isArray((message as any)?.documentMentionEmails)
        ? ((message as any).documentMentionEmails as unknown[]).filter(
            (e): e is string => typeof e === 'string' && !!e.trim(),
          )
        : [];
      if (mentionEmails.length > 0) {
        const content = String((message as any)?.content || (message as any)?.text || '');
        notifyDocumentMentionsAsync({
          projectId,
          filePath,
          authorEmail: email,
          messageSeq: row.seq,
          mentionEmails,
          excerpt: content.slice(0, 120),
          shareToken: body.shareToken?.trim() || undefined,
        });
      }
    } catch {
      // ignore
    }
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
      shareToken?: string;
    };
    const projectId = body.projectId !== undefined ? Number(body.projectId) : NaN;
    const filePath = (body.filePath || '').trim();
    const executorSessionId = (body.executorSessionId || '').trim();
    if (!Number.isFinite(projectId) || !filePath || !executorSessionId) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing fields' });
    }
    const scope = await normalizeDocumentThreadScope(
      projectId,
      filePath,
      body.shareToken?.trim(),
    );
    try {
      await assertDocumentThreadAccess(
        scope.projectId,
        scope.filePath,
        email,
        'agent',
        body.shareToken?.trim(),
      );
    } catch {
      return reply.code(403).send({ code: 403, data: null, message: 'Forbidden' });
    }
    const key = documentThreadKey(scope.projectId, scope.filePath);
    publishDocumentAgentStart(key, {
      executorSessionId,
      executorEmail: email,
      messageId: body.messageId,
      projectId: scope.projectId,
      filePath: scope.filePath,
    });
    return { code: 0, data: { ok: true }, message: 'ok' };
  });

  // GET /api/document/thread/events?projectId=&filePath=&token= — SSE
  fastify.get('/thread/events', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { projectId: rawPid, filePath: rawPath, shareToken } = request.query as {
      projectId?: string;
      filePath?: string;
      shareToken?: string;
    };
    const projectId = rawPid !== undefined && rawPid !== '' ? Number(rawPid) : NaN;
    const filePath = (rawPath || '').trim();
    if (!Number.isFinite(projectId) || !filePath) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });
    }
    const scope = await normalizeDocumentThreadScope(
      projectId,
      filePath,
      shareToken?.trim(),
    );
    try {
      // The stream only carries reads (thread.message / thread.reply / agent.start);
      // posting still requires 'chat' on its own endpoint. Requiring 'chat' here left
      // read-only viewers with a permanently dead receive channel.
      await assertDocumentThreadAccess(
        scope.projectId,
        scope.filePath,
        email,
        'view',
        shareToken?.trim(),
      );
    } catch (err: any) {
      // A rejected stream is silent on the client (EventSource cannot read the
      // status), so record why: identity/capability problems show up here only.
      console.warn(
        '[document-thread] SSE denied',
        JSON.stringify({
          email,
          projectId: scope.projectId,
          filePath: scope.filePath,
          hasShareToken: Boolean(shareToken?.trim()),
          cause: String(err?.message || err),
        }),
      );
      return reply.code(403).send({ code: 403, data: null, message: 'Forbidden' });
    }

    const key = documentThreadKey(scope.projectId, scope.filePath);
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
