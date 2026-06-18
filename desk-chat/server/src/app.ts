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
import { authRoutes } from './routes/auth';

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

  // ── Routes ───────────────────────────────────────────
  app.register(registerRoutes, { prefix: '/api' });

  // ── Default route: serve sally-chat SPA as homepage ──
  const indexHtml = fs.readFileSync(path.join(publicDir, 'sally-chat/sally-chat/index.html'), 'utf-8');
  app.get('/', async (request, reply) => {
    reply.type('text/html').send(indexHtml);
  });

  // ── SPA fallback ─────────────────────────────────────
  // API routes that don't exist → 404
  // /admin/* → admin SPA
  // Everything else → sally-chat SPA (supports client-side routes like /chat)
  app.setNotFoundHandler(async (request, reply) => {
    const url = request.url;
    if (url.startsWith('/api/')) {
      return reply.code(404).send({ error: 'Not found' });
    }
    if (url.startsWith('/admin/')) {
      return reply.sendFile('admin/index.html');
    }
    return reply.type('text/html').send(indexHtml);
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
