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
import { startDelegateQueueConsumer } from './services/agent-loop/delegate-queue';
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
    // UUID request id on errors and 5xx bodies for support lookup
    genReqId: () => randomUUID(),
  });

  // ── Global error handler: log + return requestId ─────────────
  // Uncaught route errors land here. 5xx details go to error_logs via onResponse (error stored on request).
  app.setErrorHandler((error, request, reply) => {
    const statusCode = (error as any).statusCode || 500;
    if (statusCode >= 500) {
      // Stash for onResponse to record message/stack
      (request as any).__error = error;
      request.log.error({ err: error, requestId: request.id, url: request.url }, 'unhandled server error');
    }
    // Client receives requestId for admin error-log lookup
    return reply.status(statusCode).send({
      error: (error as Error).message || 'Internal Server Error',
      requestId: request.id,
    });
  });

  // ── Persist /api/* 5xx responses to error_logs ──
  // Streamed chat_proxy hijacks reply; status is logged inside routes/chat-proxy.ts.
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

  // Purge error logs older than 30 days (best-effort)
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

  // NOTE: Skip @fastify/compress — v8.3.1 on Node 22 + Fastify 5 returns 0-byte responses (premature close).
  // Use reverse proxy gzip/br in production.

  const publicDir = path.resolve(__dirname, '../public');

  // ── VitePress /docs (register before fastifyStatic) ──────────
  // cleanUrls serves guide/foo.html at /docs/guide/foo; static 404 would not reach API routes.
  const docsIndexPath = path.join(publicDir, 'docs/index.html');
  const hasDocsSite = fs.existsSync(docsIndexPath);
  const docsRootDir = path.join(publicDir, 'docs');
  const docs404Path = path.join(docsRootDir, '404.html');

  const DOCS_ASSET_EXT =
    /\.(js|mjs|cjs|css|woff2?|ttf|otf|png|jpe?g|gif|svg|ico|webp|wasm|json|map)$/i;

  const docsMimeType = (filePath: string): string => {
    const ext = path.extname(filePath).toLowerCase();
    const types: Record<string, string> = {
      '.js': 'text/javascript',
      '.mjs': 'text/javascript',
      '.cjs': 'text/javascript',
      '.css': 'text/css',
      '.json': 'application/json',
      '.woff2': 'font/woff2',
      '.woff': 'font/woff',
      '.svg': 'image/svg+xml',
      '.wasm': 'application/wasm',
      '.html': 'text/html',
      '.map': 'application/json',
    };
    return types[ext] ?? 'application/octet-stream';
  };

  /** Resolved on-disk path; fall back to /docs/assets/foo.js when clients request /docs/guide/foo.js by mistake */
  const resolveDocsAssetFile = (urlPath: string): string | null => {
    const rel = urlPath.slice('/docs'.length).replace(/^\//, '');
    if (!rel || rel.includes('..')) return null;
    const resolvedRoot = path.resolve(docsRootDir);
    const direct = path.resolve(docsRootDir, rel);
    if (direct.startsWith(`${resolvedRoot}${path.sep}`) && fs.existsSync(direct) && fs.statSync(direct).isFile()) {
      return direct;
    }
    const base = path.basename(rel);
    if (!DOCS_ASSET_EXT.test(base)) return null;
    for (const candidate of [
      path.join(docsRootDir, 'assets', base),
      path.join(docsRootDir, 'assets', 'chunks', base),
    ]) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
    }
    return null;
  };

  const sendDocsAsset = (reply: import('fastify').FastifyReply, filePath: string, urlPath: string) => {
    const leaf = urlPath.split('/').pop() ?? '';
    const immutable = /\/assets\//.test(urlPath) || /\.[0-9a-f]{8,}\./i.test(leaf);
    return reply
      .header('Cache-Control', immutable ? 'public, max-age=2592000, immutable' : 'public, max-age=3600')
      .type(docsMimeType(filePath))
      .send(fs.createReadStream(filePath));
  };

  const resolveVitePressDocFile = (urlWithQuery: string): string | null => {
    if (!hasDocsSite) return null;
    const urlPath = urlWithQuery.split('?')[0];
    if (!urlPath.startsWith('/docs')) return null;
    if (urlPath === '/docs' || urlPath === '/docs/') return docsIndexPath;
    let rel = urlPath.slice('/docs'.length).replace(/^\//, '').replace(/\/$/, '');
    if (!rel || rel.includes('..')) return null;
    // VitePress cleanUrls: map stray *.md / *.html client paths to on-disk .html
    if (rel.endsWith('.md')) rel = rel.slice(0, -3);
    else if (rel.endsWith('.html')) rel = rel.slice(0, -5);
    const segments = rel.split('/').filter(Boolean);
    const base = path.join(docsRootDir, ...segments);
    const resolvedRoot = path.resolve(docsRootDir);
    const resolvedBase = path.resolve(base);
    if (resolvedBase !== resolvedRoot && !resolvedBase.startsWith(`${resolvedRoot}${path.sep}`)) {
      return null;
    }
    for (const candidate of [`${resolvedBase}.html`, path.join(resolvedBase, 'index.html')]) {
      if (fs.existsSync(candidate)) return candidate;
    }
    return null;
  };

  const sendDocsPage = (reply: import('fastify').FastifyReply, urlWithQuery: string) => {
    const file = resolveVitePressDocFile(urlWithQuery);
    if (file) {
      return reply.header('Cache-Control', 'no-cache').type('text/html').send(fs.readFileSync(file, 'utf-8'));
    }
    if (hasDocsSite && fs.existsSync(docs404Path)) {
      return reply
        .code(404)
        .header('Cache-Control', 'no-cache')
        .type('text/html')
        .send(fs.readFileSync(docs404Path, 'utf-8'));
    }
    return reply.code(404).send({ error: 'Not found' });
  };

  const docsRequestPath = (request: import('fastify').FastifyRequest): string => {
    const star = (request.params as { '*'?: string })['*'];
    if (typeof star === 'string') {
      return `/docs/${star}`.split('?')[0];
    }
    return request.url.split('?')[0];
  };

  const sendDocsIndex = (reply: import('fastify').FastifyReply) => sendDocsPage(reply, '/docs/');

  app.get('/docs', async (_request, reply) => sendDocsIndex(reply));
  app.get('/docs/', async (_request, reply) => sendDocsIndex(reply));
  app.get('/docs/*', async (request, reply) => {
    const urlPath = docsRequestPath(request);
    const query = request.url.includes('?') ? request.url.slice(request.url.indexOf('?')) : '';
    const leaf = urlPath.split('/').pop() ?? '';
    if (leaf.includes('.')) {
      const asset = resolveDocsAssetFile(urlPath);
      if (asset) return sendDocsAsset(reply, asset, urlPath);
    }
    return sendDocsPage(reply, urlPath + query);
  });

  // Serve static files from public/
  await app.register(fastifyStatic, {
    root: publicDir,
    prefix: '/',
    decorateReply: false,
    cacheControl: false,
    // Hashed plugin chunks: long cache; HTML no-cache; other assets short cache.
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
  // Chat SPA uses relative assets; served via fastifyStatic below.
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

  // ── Portal at / (product intro + entry links); admin SPA under /admin ──
  const welcomeHtmlPath = path.join(publicDir, 'welcome/welcome.html');
  const hasWelcomeSpa = fs.existsSync(welcomeHtmlPath);
  const welcomeIndexHtml = hasWelcomeSpa ? fs.readFileSync(welcomeHtmlPath, 'utf-8') : '';

  const adminHtmlPath = path.join(publicDir, 'admin/index.html');
  const hasAdminSpa = fs.existsSync(adminHtmlPath);
  const adminIndexHtml = hasAdminSpa ? fs.readFileSync(adminHtmlPath, 'utf-8') : '';

  const sendAdminIndex = (reply: import('fastify').FastifyReply) => {
    if (!hasAdminSpa) {
      return reply.code(404).send({ error: 'Not found' });
    }
    return reply.header('Cache-Control', 'no-cache').type('text/html').send(adminIndexHtml);
  };

  app.get('/', async (_request, reply) => {
    if (hasWelcomeSpa) {
      return reply.header('Cache-Control', 'no-cache').type('text/html').send(welcomeIndexHtml);
    }
    // Back-compat when welcome bundle is missing (dev without web-admin build)
    return sendAdminIndex(reply);
  });

  app.get('/admin', async (_request, reply) => sendAdminIndex(reply));
  app.get('/admin/', async (_request, reply) => sendAdminIndex(reply));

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
    if (url === '/admin' || url.startsWith('/admin/')) {
      return sendAdminIndex(reply);
    }
    if (url.startsWith('/docs')) {
      return sendDocsPage(reply, url);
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
      // ai-format presets from admin; client fetches remotely with built-in fallback.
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

  // Relay cloud transit TTL cleanup (docs §6.5)
  startRelayTransitCleanup();

  // Sub-agent delegation queue consumer (multi-instance delegate job pickup;
  // no-op without REDIS_URL — single-instance delegation stays local-only).
  startDelegateQueueConsumer();

  try {
    await app.listen({ port: PORT, host: HOST });
    console.log(`🚀 Server running at http://${HOST}:${PORT}`);
    console.log(`   Environment: ${process.env.NODE_ENV || 'development'}`);

    // Relay gateway: desktop devices upgrade to WSS at /relay (see server/src/relay/, docs §12.2).
    // Runs in-process today; split out when device/stream limits are exceeded.
    attachRelayGateway(app);
    console.log('   Relay gateway ready at /relay (WS upgrade)');
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

start();

