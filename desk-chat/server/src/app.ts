import Fastify from 'fastify';
import cors from '@fastify/cors';
import formbody from '@fastify/formbody';
import fastifyStatic from '@fastify/static';
import multipart from '@fastify/multipart';
import { config } from 'dotenv';
import path from 'path';
import fs from 'fs';
import { randomUUID } from 'crypto';
import { initDatabase } from './plugins/database';
import authPlugin from './plugins/auth';
import { registerRoutes } from './routes/index';
import { authRoutes } from './routes/auth';
import { sourcesRoutes } from './routes/sources';
import { workspaceRoutes } from './routes/workspace';
import { workspaceRemoteRoutes } from './routes/workspace-remote';
import { recordErrorLog, cleanupOldErrors } from './service/error-log';

// Load .env
config();

const PORT = parseInt(process.env.PORT || '3002', 10);
const HOST = process.env.HOST || '127.0.0.1';

async function buildApp() {
  const app = Fastify({
    logger: {
      level: process.env.NODE_ENV === 'development' ? 'info' : 'warn',
    },
    bodyLimit: 50 * 1024 * 1024, // 50MB
    // UUID request id：错误日志与 500 响应体都带该 id，便于检索
    genReqId: () => randomUUID(),
  });

  // ── 全局错误处理：记录异常 + 返回 requestId ─────────────
  app.setErrorHandler((error, request, reply) => {
    const statusCode = (error as any).statusCode || 500;
    if (statusCode >= 500) {
      // 暂存错误对象，onResponse Hook 据此写入 error_logs
      (request as any).__error = error;
      request.log.error({ err: error, requestId: request.id, url: request.url }, 'unhandled server error');
    }
    return reply.status(statusCode).send({
      error: (error as Error).message || 'Internal Server Error',
      requestId: request.id,
    });
  });

  // ── 临时诊断：/history 与 /message 请求逐条打日志 ──
  app.addHook('onResponse', async (request, reply) => {
    const u = request.url.split('?')[0];
    if (!u.startsWith('/api/history') && !u.startsWith('/api/message')) return;
    request.log.warn({
      diag: 'session-save',
      method: request.method,
      url: u,
      status: reply.statusCode,
      email: (request as any).userEmail || '',
      bodyKeys: request.body && typeof request.body === 'object' ? Object.keys(request.body as any) : [],
    }, 'history-request');
  });

  // ── 全局异常日志 Hook：/api/* 的 5xx 请求写入 error_logs ──
  app.addHook('onResponse', async (request, reply) => {
    if (!request.url.startsWith('/api/')) return;
    if (reply.statusCode < 500) return;
    const error = (request as any).__error;
    await recordErrorLog({
      requestId: request.id,
      email: (request as any).userEmail || '',
      method: request.method,
      path: request.url.split('?')[0],
      statusCode: reply.statusCode,
      error,
      requestBody: request.body,
      ip: (request.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || request.ip,
      userAgent: request.headers['user-agent'] as string,
    });
  });

  // 每天清理 30 天前的异常日志（尽力而为，失败不影响服务）
  setInterval(() => { cleanupOldErrors(30); }, 24 * 60 * 60 * 1000).unref();

  // ── Plugins ──────────────────────────────────────────
  await app.register(cors, {
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'request-id', 'email', 'version', 'user-email'],
  });

  await app.register(formbody);
  await app.register(multipart, {
    limits: {
      fileSize: 50 * 1024 * 1024, // 50MB
    },
  });

  // Normalize request body: empty JSON → {} / string body → try JSON.parse
  app.addHook('preHandler', async (request) => {
    if (request.method === 'POST' || request.method === 'PUT') {
      const contentType = request.headers['content-type'] || '';
      if (contentType.includes('application/json') && request.body === undefined) {
        (request as any).body = {};
      }
      // If body is a raw string (e.g. missing Content-Type), try to parse it as JSON
      if (typeof request.body === 'string') {
        try {
          (request as any).body = JSON.parse(request.body as string);
        } catch {
          // keep as string if not valid JSON
        }
      }
    }
  });

  // Serve static files from public/
  const publicDir = path.resolve(__dirname, '../public');
  await app.register(fastifyStatic, {
    root: publicDir,
    prefix: '/',
    decorateReply: false,
  });

  // ── Database ─────────────────────────────────────────
  await initDatabase();

  // ── Auth Plugin (checks system activation on every request) ──
  app.register(authPlugin);

  // ── Auth routes (/auth/activate, /auth/status) ───────────
  app.register(authRoutes, { prefix: '/auth' });

  // ── Source management (/sources) ─────────────────────────
  // Top-level registration keeps source login reachable before activation
  // (the auth hook only guards /api/* paths); /api/sources is also
  // registered via routes/index.ts.
  app.register(sourcesRoutes, { prefix: '/sources' });

  // ── Workspace static routes (/workspace/:projectId/*) ────
  // Outside /api so project HTML can be previewed as a static site
  // (relative asset URLs resolve against /workspace/:projectId/...).
  app.register(workspaceRoutes);
  app.register(workspaceRemoteRoutes);

  // ── Routes ───────────────────────────────────────────
  app.register(registerRoutes, { prefix: '/api' });

  // ── Default route: serve sally-chat SPA as homepage ──
  // NOTE: read index.html per request (NOT cached at boot) — otherwise a
  // rebuild (which regenerates hashed bundle filenames) leaves the server
  // serving a stale bundle reference until the server is restarted.
  const readIndexHtml = () =>
    fs.readFileSync(path.join(publicDir, 'sally-chat/sally-chat/index.html'), 'utf-8');
  app.get('/', async (request, reply) => {
    reply.type('text/html').send(readIndexHtml());
  });

  // ── SPA fallback ─────────────────────────────────────
  // API routes that don't exist → 404
  // /admin/* → admin SPA
  // Everything else → sally-chat SPA (supports client-side routes like /chat)
  const readAdminIndexHtml = () =>
    fs.readFileSync(path.join(publicDir, 'admin/index.html'), 'utf-8');
  app.setNotFoundHandler(async (request, reply) => {
    const url = request.url;
    if (url.startsWith('/api/')) {
      return reply.code(404).send({ error: 'Not found' });
    }
    if (url.startsWith('/admin/')) {
      return reply.type('text/html').send(readAdminIndexHtml());
    }
    return reply.type('text/html').send(readIndexHtml());
  });

  // ── Server config — exposes active ports to frontend ──
  app.get('/api/server-config', async () => {
    const httpPort = parseInt(process.env.PORT || '5893', 10);
    const httpsPort = parseInt(process.env.HTTPS_PORT || String(httpPort + 1), 10);
    return {
      httpPort,
      httpsPort,
      serverUrl: `http://127.0.0.1:${httpPort}`,
    };
  });

  app.get('/api/browser-bridge/status', async () => {
    const { isBrowserBridgeAvailable } = await import('./lib/browser-bridge/client');
    return { available: isBrowserBridgeAvailable() };
  });

  // ── Health check ─────────────────────────────────────
  app.get('/health', async () => {
    return { status: 'ok', timestamp: new Date().toISOString() };
  });

  return app;
}

async function start() {
  const app = await buildApp();

  try {
    await app.listen({ port: PORT, host: HOST });
    console.log(`🚀 Server running at http://${HOST}:${PORT}`);
    console.log(`   Environment: ${process.env.NODE_ENV || 'development'}`);

    // Relay 隧道客户端：桌面端主动出站 WSS 连企业服 /relay（docs 第 6 节）。
    // 「允许移动端控制」默认关闭，开启后按企业源建立隧道；此处仅启动管理器，
    // 不改变默认行为，对现有单机使用零影响。
    const { relayTunnelManager } = await import('./relay/manager');
    relayTunnelManager.start();
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

start();
