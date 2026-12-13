/**
 * Desk embedded browser: project history + UI navigate (proxies to Main bridge).
 */
import { FastifyInstance } from 'fastify';
import { resolveProjectRoot } from '../utils/project-root';
import {
  appendBrowserHistory,
  listBrowserHistory,
} from '../lib/browser-history/store';
import {
  browserNavigate,
  isBrowserBridgeAvailable,
} from '../lib/browser-bridge/client';

export async function browserRoutes(fastify: FastifyInstance) {
  fastify.get('/history', async (request) => {
    const { projectId: rawId, q, limit } = request.query as {
      projectId?: string;
      q?: string;
      limit?: string;
    };
    const projectId = Number(rawId);
    if (!Number.isFinite(projectId)) {
      return { code: 400, message: 'projectId is required' };
    }
    const root = await resolveProjectRoot(projectId);
    const data = await listBrowserHistory(root, {
      q,
      limit: limit ? Number(limit) : undefined,
    });
    return { code: 0, data };
  });

  fastify.post('/navigate', async (request) => {
    const body = request.body as {
      projectId?: number;
      sessionId?: string;
      url?: string;
      title?: string;
    };
    const projectId = Number(body.projectId);
    const sessionId = String(body.sessionId ?? '').trim();
    const url = String(body.url ?? '').trim();
    if (!Number.isFinite(projectId) || !sessionId || !url) {
      return { code: 400, message: 'projectId, sessionId, and url are required' };
    }
    if (!isBrowserBridgeAvailable()) {
      return { code: 503, message: 'Embedded browser bridge is not running' };
    }
    const root = await resolveProjectRoot(projectId);
    const message = await browserNavigate(sessionId, url);
    const title = body.title?.trim() || message.match(/\(([^)]+)\)/)?.[1];
    await appendBrowserHistory(root, { url, title });
    return { code: 0, data: { message } };
  });
}