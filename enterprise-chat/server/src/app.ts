import Fastify from 'fastify';
import cors from '@fastify/cors';
import formbody from '@fastify/formbody';
import fastifyStatic from '@fastify/static';
import compress from '@fastify/compress';
import multipart from '@fastify/multipart';
import { config } from 'dotenv';
import path from 'path';
import fs from 'fs';
import { initDatabase } from './plugins/database';
import authPlugin from './plugins/auth';
import { registerRoutes } from './routes/index';
import { authRoutes } from './routes/auth';
import { logoRoutes } from './routes/site';
import { SKILLS_DIR } from './constants/paths';

// Load .env
config();

const PORT = parseInt(process.env.PORT || '3000', 10);
const HOST = process.env.HOST || '127.0.0.1';

async function buildApp() {
  const app = Fastify({
    logger: {
      level: process.env.NODE_ENV === 'development' ? 'info' : 'warn',
    },
    bodyLimit: 50 * 1024 * 1024, // 50MB
  });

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

  // ── Compression (br/gzip) for static + JSON responses ──
  // SSE/streaming replies hijack reply.raw and bypass this plugin, so
  // /api/chat_proxy is unaffected.
  await app.register(compress, {
    threshold: 1024,
  });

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

  try {
    await app.listen({ port: PORT, host: HOST });
    console.log(`🚀 Server running at http://${HOST}:${PORT}`);
    console.log(`   Environment: ${process.env.NODE_ENV || 'development'}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

start();
