/**
 * Desk embedded browser: project history, bookmarks, UI navigate.
 */
import { FastifyInstance } from 'fastify';
import { resolveProjectRoot } from '../utils/project-root';
import {
  addBrowserBookmark,
  appendBrowserHistory,
  listBrowserBookmarks,
  listBrowserHistory,
  MAX_BROWSER_BOOKMARKS,
  MAX_BROWSER_HISTORY_ENTRIES,
  removeBrowserBookmark,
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
    return { code: 0, data, limits: { maxHistory: MAX_BROWSER_HISTORY_ENTRIES } };
  });

  fastify.get('/bookmarks', async (request) => {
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
    const data = await listBrowserBookmarks(root, {
      q,
      limit: limit ? Number(limit) : undefined,
    });
    return { code: 0, data, limits: { maxBookmarks: MAX_BROWSER_BOOKMARKS } };
  });

  fastify.post('/bookmarks', async (request) => {
    const body = request.body as { projectId?: number; url?: string; title?: string };
    const projectId = Number(body.projectId);
    const url = String(body.url ?? '').trim();
    if (!Number.isFinite(projectId) || !url) {
      return { code: 400, message: 'projectId and url are required' };
    }
    const root = await resolveProjectRoot(projectId);
    try {
      await addBrowserBookmark(root, { url, title: body.title });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { code: 400, message };
    }
    return { code: 0, data: { ok: true } };
  });

  fastify.post('/bookmarks/remove', async (request) => {
    const body = request.body as { projectId?: number; url?: string };
    const projectId = Number(body.projectId);
    const url = String(body.url ?? '').trim();
    if (!Number.isFinite(projectId) || !url) {
      return { code: 400, message: 'projectId and url are required' };
    }
    const root = await resolveProjectRoot(projectId);
    const removed = await removeBrowserBookmark(root, url);
    return { code: 0, data: { removed } };
  });

  fastify.post('/history/record', async (request) => {
    const body = request.body as { projectId?: number; url?: string; title?: string };
    const projectId = Number(body.projectId);
    const url = String(body.url ?? '').trim();
    if (!Number.isFinite(projectId) || !url) {
      return { code: 400, message: 'projectId and url are required' };
    }
    const root = await resolveProjectRoot(projectId);
    await appendBrowserHistory(root, { url, title: body.title });
    return { code: 0, data: { ok: true } };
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
    try {
      const message = await browserNavigate(sessionId, url);
      const title = body.title?.trim() || message.match(/\(([^)]+)\)/)?.[1];
      await appendBrowserHistory(root, { url, title });
      return { code: 0, data: { message, title: title || url } };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        code: 502,
        message:
          message.includes('Invalid token')
            ? 'Embedded browser auth failed. Quit and relaunch Sally desk, or retry after the app has fully started.'
            : message,
      };
    }
  });
}