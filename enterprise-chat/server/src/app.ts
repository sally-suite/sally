import Fastify from 'fastify';
import cors from '@fastify/cors';
import formbody from '@fastify/formbody';
import fastifyStatic from '@fastify/static';
import multipart from '@fastify/multipart';
import { config } from 'dotenv';
import path from 'path';
import fs from 'fs';
import { initDatabase } from './plugins/database';
import authPlugin from './plugins/auth';
import { registerRoutes } from './routes/index';
import { startNotificationDispatcher } from './service/dispatcher-role';
import { startRelayTransitCleanup } from './service/relay-transit';
import { authRoutes } from './routes/auth';
import { logoRoutes } from './routes/site';
import { workspaceRoutes } from './routes/workspace';
import { SKILLS_DIR } from './constants/paths';
import { getOnlyOfficeConfig } from './utils/onlyoffice-config';
import { recordErrorLog, cleanupOldErrors } from './service/error-log';
import { randomUUID } from 'crypto';
import { attachRelayGateway } from './relay/gateway';

// Load enterprise-chat/server/.env (not repo root), regardless of process cwd.
config({ path: path.resolve(__dirname, '../.env') });

const PORT = parseInt(process.env.PORT || '3000', 10);
const HOST = process.env.HOST || '127.0.0.1';

async function buildApp() {
  const app = Fastify({
    logger: {
      level: process.env.NODE_ENV === 'development' ? 'info' : 'warn',
    },
    bodyLimit: 50 * 1024 * 1024, // 50MB
    // UUID request id：错误日志与 500 响应体都带该 id，便于用户报障时精确检索
    genReqId: () => randomUUID(),
  });

  // ── 全局错误处理：记录异常 + 返回 requestId ─────────────
  // 未被路由 try/catch 捕获的异常统一到这里。5xx 详情由下方
  // onResponse Hook 写入 error_logs（错误对象暂存在 request 上）。
  app.setErrorHandler((error, request, reply) => {
    const statusCode = (error as any).statusCode || 500;
    if (statusCode >= 500) {
      // 暂存错误对象，onResponse Hook 据此记录 message/stack
      (request as any).__error = error;
      request.log.error({ err: error, requestId: request.id, url: request.url }, 'unhandled server error');
    }
    // 客户端可拿到 requestId，报障时提供给管理员在"错误日志"页检索
    return reply.status(statusCode).send({
      error: (error as Error).message || 'Internal Server Error',
      requestId: request.id,
    });
  });

  // ── 全局异常日志 Hook：/api/* 的 5xx 请求写入 error_logs ──
  // 流式响应（chat_proxy）已 hijack reply，状态码不在走这里，
  // 由 routes/chat-proxy.ts 内部手动记录。
  app.addHook('onResponse', async (request, reply) => {
    if (!request.url.startsWith('/api/')) return;
    if (reply.statusCode < 500) return;
    const error = (request as any).__error;
    await recordErrorLog({
      requestId: request.id,
      email: request.userEmail || '',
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

  // NOTE: 不注册 @fastify/compress。8.3.1 版本在 Node 22 + fastify 5 下
  // 所有压缩响应会返回 0 字节（premature close），desk-chat 也未启用。
  // 生产环境建议由反向代理（nginx 等）统一做 gzip/br 压缩。

  // Serve static files from public/
  const publicDir = path.resolve(__dirname, '../public');
  await app.register(fastifyStatic, {
    root: publicDir,
    prefix: '/',
    decorateReply: false,
    cacheControl: false,
    // 插件页面加载大量 JS chunk：带 hash 的构建产物长期缓存，
    // HTML 不缓存（保证发版后立即生效），其余静态资源短缓存。
    setHeaders: (res, pathname) => {
      if (/\/assets\//.test(pathname) || /\.[0-9a-f]{8,}\.[jt]s(\.map|\.css)?$/.test(pathname)) {
        res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
      } else if (pathname.endsWith('.html') || pathname.endsWith('/')) {
        res.setHeader('Cache-Control', 'no-cache');
      } else {
        res.setHeader('Cache-Control', 'public, max-age=3600');
      }
    },
  });

  // ── Database ─────────────────────────────────────────
  // Connectivity check only. Schema sync + seeding live in scripts/migrate.ts
  // (run once per deployment, guarded by a PostgreSQL advisory lock) so that
  // multiple instances / PM2 cluster workers can start concurrently.
  await initDatabase();

  // ── Auth Plugin (JWT verification on protected /api routes) ──
  app.register(authPlugin);

  // ── Auth routes (/auth/activate, /auth/status, /auth/login, /auth/register) ──
  app.register(authRoutes, { prefix: '/auth' });

  // ── Routes ───────────────────────────────────────────
  app.register(registerRoutes, { prefix: '/api' });

  // ── Dynamic /logo.png override ────────────────────────
  // Serves the admin-configured site logo from the DB, falling back to the
  // bundled public/logo.png. Must be registered at the root (not under /api)
  // so it intercepts the static file references baked into HTML assets.
  app.register(logoRoutes, { publicDir });

  // Project sandbox files (HTML/CSS/assets) — must not fall through to admin SPA.
  app.register(workspaceRoutes);

  // ── /chat: serve Sally chat SPA ──
  // 构建产物以相对路径引用资源，直接走本机 fastifyStatic 静态服务。
  const chatHtmlPath = path.join(publicDir, 'sally-chat/sally-chat/index.html');
  const hasChatSpa = fs.existsSync(chatHtmlPath);
  const chatIndexHtml = hasChatSpa ? fs.readFileSync(chatHtmlPath, 'utf-8') : '';
  app.get('/chat', async (_request, reply) => {
    if (!hasChatSpa) {
      return reply.code(404).send({ error: 'Not found' });
    }
    reply.header('Cache-Control', 'no-cache').type('text/html').send(chatIndexHtml);
  });
  app.get('/chat/*', async (_request, reply) => {
    if (!hasChatSpa) {
      return reply.code(404).send({ error: 'Not found' });
    }
    reply.header('Cache-Control', 'no-cache').type('text/html').send(chatIndexHtml);
  });

  // ── Default route: serve admin SPA as homepage ──
  const adminHtmlPath = path.join(publicDir, 'admin/index.html');
  const hasAdminSpa = fs.existsSync(adminHtmlPath);
  const adminIndexHtml = hasAdminSpa ? fs.readFileSync(adminHtmlPath, 'utf-8') : '';
  app.get('/', async (request, reply) => {
    if (!hasAdminSpa) {
      return reply.code(404).send({ error: 'Not found' });
    }
    reply.type('text/html').send(adminIndexHtml);
  });

  // ── SPA fallback ─────────────────────────────────────
  // API routes that don't exist → 404
  // Everything else → admin SPA (supports client-side routes like /admin/...)
  app.setNotFoundHandler(async (request, reply) => {
    const url = request.url;
    if (url.startsWith('/api/')) {
      return reply.code(404).send({ error: 'Not found' });
    }
    if (url.startsWith('/workspace/')) {
      return reply.code(404).send({ error: 'Not found' });
    }
    if (url === '/chat' || url.startsWith('/chat/')) {
      if (hasChatSpa) {
        return reply.header('Cache-Control', 'no-cache').type('text/html').send(chatIndexHtml);
      }
      return reply.code(404).send({ error: 'Not found' });
    }
    if (hasAdminSpa) {
      return reply.type('text/html').send(adminIndexHtml);
    }
    return reply.code(404).send({ error: 'Not found' });
  });

  // ── Server config — exposes base URL to frontend ──
  app.get('/api/server-config', async () => {
    const httpPort = parseInt(process.env.PORT || '3000', 10);
    const domainName = process.env.DOMAIN_NAME || `http://127.0.0.1:${httpPort}`;
    // HTTPS base for Office add-ins: the manifest must embed https URLs, and
    // enterprises provide their own trusted TLS certificate (e.g. terminated
    // at a reverse proxy). When DOMAIN_NAME is an https URL, expose it so the
    // admin UI can default the manifest domain to it; otherwise null and the
    // UI derives `https://<host>` itself.
    const httpsBase = domainName.toLowerCase().startsWith('https://')
      ? domainName.replace(/\/+$/, '')
      : null;
    const ooCfg = await getOnlyOfficeConfig();
    return {
      httpPort,
      serverUrl: domainName,
      httpsBase,
      // Enterprise-only capability: the server can serve admin-configured
      // overrides for built-in agents. Non-enterprise backends omit this flag,
      // so the client skips fetching built-in overrides and keeps defaults.
      agentOverridesEnabled: true,
      // AI 智能排版（ai-format）模板由管理端维护；客户端据此决定是否拉取远端模板，
      // 拉取失败时回退内置默认配置。
      formatPresetsEnabled: true,
      // Skills are installed server-side into a shared directory. Expose the
      // absolute path so the client can inject it into the agent system prompt
      // ({{SKILLS_DIR}} placeholder) — the desktop app keeps ~/.Sally/skills.
      skillsPath: SKILLS_DIR,
      onlyOfficeUrl: ooCfg.publicUrl,
      // Edition drives the AI side-panel channel: developer → Automation API
      // connector; enterprise → plugin bridge (no createConnector on DS side).
      onlyOfficeEdition: ooCfg.edition,
      // Capability flag: whether editors offer the collaboration (room chat)
      // mode in addition to AI mode. Admin-managed, cached ~10s.
      onlyOfficeCollaboration: ooCfg.collaboration,
    };
  });

  // ── Health check ─────────────────────────────────────
  app.get('/health', async () => {
    return { status: 'ok', timestamp: new Date().toISOString() };
  });

  return app;
}

async function start() {
  const app = await buildApp();

  // Background scanner for delayed notification deliveries (email channel).
  startNotificationDispatcher();

  // Relay 文件云中转暂存层的 TTL 定时清理（docs 6.5）
  startRelayTransitCleanup();

  try {
    await app.listen({ port: PORT, host: HOST });
    console.log(`🚀 Server running at http://${HOST}:${PORT}`);
    console.log(`   Environment: ${process.env.NODE_ENV || 'development'}`);

    // Relay 网关：桌面端设备出站 WSS 长连接入口（升级路径 /relay）。
    // 逻辑上独立成 server/src/relay/ 模块（docs 12.2 设计缝），部署上仍与本
    // 进程同跑；Phase 2 设备量/并发流超阈值时整体拆分为独立进程。
    attachRelayGateway(app);
    console.log('   Relay gateway ready at /relay (WS upgrade)');
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

start();

