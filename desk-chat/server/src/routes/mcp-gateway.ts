import { FastifyInstance, FastifyRequest } from 'fastify';
import { getManager } from '../lib/mcp-gateway/manager';
import MessageRouter from '../lib/mcp-gateway/router';
import config from '../lib/mcp-gateway/config';
import {
  loadUserServers,
  addUserServer,
  updateUserServer,
  removeUserServer,
  setServerAuthHeaders,
  getServerAuthHeaders,
} from '../lib/mcp-gateway/user-store';

const router = new MessageRouter();

function parseJsonRpcMessage(body: any): Record<string, any> | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  if (body.jsonrpc !== '2.0' || typeof body.method !== 'string') return null;
  return body;
}

function extractPassthroughAuthHeaders(request: FastifyRequest): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const [rawName, rawValue] of Object.entries(request.headers)) {
    const name = String(rawName || '').toLowerCase();
    if (!name.startsWith('x-mcp-auth-')) continue;
    const target = name.slice('x-mcp-auth-'.length).trim().toLowerCase();
    if (!target) continue;
    headers[target] = Array.isArray(rawValue) ? rawValue.join(',') : String(rawValue);
  }
  return headers;
}

function requireAdmin(request: FastifyRequest): boolean {
  if (!config.mcpAdminToken) return true;
  const auth = request.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  return token === config.mcpAdminToken;
}

export async function mcpGatewayRoutes(fastify: FastifyInstance) {
  // ── GET /api/mcp-gateway ──────────────────────────────────
  fastify.get('/', async () => ({
    name: 'MCP Gateway',
    version: '1.1.0',
    endpoints: {
      mcp: 'POST /api/mcp-gateway/mcp - JSON-RPC endpoint',
      health: 'GET /api/mcp-gateway/health - Health check',
      servers: 'GET /api/mcp-gateway/servers - List servers',
      serverTools: 'GET /api/mcp-gateway/servers/:serverId/tools - List server tools',
      adminServers: 'GET /api/mcp-gateway/admin/servers - Admin: list servers with config',
      register: 'POST /api/mcp-gateway/admin/servers/register - Admin: register server',
      unregister: 'POST /api/mcp-gateway/admin/servers/unregister - Admin: unregister server',
      start: 'POST /api/mcp-gateway/admin/servers/start - Admin: start server',
      stop: 'POST /api/mcp-gateway/admin/servers/stop - Admin: stop server',
    },
  }));

  // ── GET /api/mcp-gateway/health ───────────────────────────
  fastify.get('/health', async () => {
    const manager = getManager();
    return { status: 'ok', servers: manager.listServers() };
  });

  // ── GET /api/mcp-gateway/servers ──────────────────────────
  fastify.get('/servers', async () => {
    const manager = getManager();
    return { servers: manager.listServers() };
  });

  // ── GET /api/mcp-gateway/servers/:serverId/tools ──────────
  fastify.get('/servers/:serverId/tools', async (request, reply) => {
    const { serverId } = request.params as { serverId: string };
    const manager = getManager();
    try {
      const result = await manager.sendRequest(serverId, 'tools/list', {});
      return { serverId, ...result };
    } catch (err: any) {
      return reply.code(500).send({ error: err.message });
    }
  });

  // ── POST /api/mcp-gateway/mcp ─────────────────────────────
  fastify.post('/mcp', async (request, reply) => {
    try {
      const payload = request.body as any;
      const passthroughAuthHeaders = extractPassthroughAuthHeaders(request);
      const routeContext = {
        passthroughAuthHeaders,
        userEmail: request.userEmail,
        projectId: payload?.projectId,
      };

      if (Array.isArray(payload)) {
        if (payload.length === 0) {
          return reply.code(400).send({
            jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' },
          });
        }
        const responses = await Promise.all(
          payload.map(async (msg) => {
            const parsed = parseJsonRpcMessage(msg);
            if (!parsed) {
              return { jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32600, message: 'Invalid Request' } };
            }
            try {
              return await router.route(parsed, routeContext);
            } catch (err: any) {
              return { jsonrpc: '2.0', id: parsed.id ?? null, error: { code: -32000, message: err.message } };
            }
          })
        );
        return reply.send(responses);
      }

      const message = parseJsonRpcMessage(payload);
      if (!message) {
        return reply.code(400).send({
          jsonrpc: '2.0', id: payload?.id ?? null, error: { code: -32600, message: 'Invalid Request' },
        });
      }

      const response = await router.route(message, routeContext);
      return reply.send(response);
    } catch (err: any) {
      return reply.code(400).send({
        jsonrpc: '2.0', id: null, error: { code: -32700, message: `Parse error: ${err.message}` },
      });
    }
  });

  // ── GET /api/mcp-gateway/mcp (also supports GET) ──────────
  fastify.get('/mcp', async (request, reply) => {
    try {
      const payload = request.body as any;
      const passthroughAuthHeaders = extractPassthroughAuthHeaders(request);

      if (Array.isArray(payload)) {
        if (payload.length === 0) {
          return reply.code(400).send({
            jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' },
          });
        }
        const responses = await Promise.all(
          payload.map(async (msg) => {
            const parsed = parseJsonRpcMessage(msg);
            if (!parsed) {
              return { jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32600, message: 'Invalid Request' } };
            }
            try {
              return await router.route(parsed, {
                passthroughAuthHeaders,
                userEmail: request.userEmail,
                projectId: (payload as any)?.projectId,
              });
            } catch (err: any) {
              return { jsonrpc: '2.0', id: parsed.id ?? null, error: { code: -32000, message: err.message } };
            }
          })
        );
        return reply.send(responses);
      }

      const message = parseJsonRpcMessage(payload);
      if (!message) {
        return reply.code(400).send({
          jsonrpc: '2.0', id: payload?.id ?? null, error: { code: -32600, message: 'Invalid Request' },
        });
      }

      const response = await router.route(message, {
        passthroughAuthHeaders,
        userEmail: request.userEmail,
        projectId: (payload as any)?.projectId,
      });
      return reply.send(response);
    } catch (err: any) {
      return reply.code(400).send({
        jsonrpc: '2.0', id: null, error: { code: -32700, message: `Parse error: ${err.message}` },
      });
    }
  });

  // ── GET /api/mcp-gateway/admin/servers ────────────────────
  fastify.get('/admin/servers', async (request, reply) => {
    if (!requireAdmin(request)) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }
    const manager = getManager();
    const servers = manager.listServers().map((s: any) => ({
      ...s,
      config: manager.getServerConfig(s.id),
    }));
    return { servers };
  });

  // ── POST /api/mcp-gateway/admin/servers/register ──────────
  fastify.post('/admin/servers/register', async (request, reply) => {
    if (!requireAdmin(request)) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }
    try {
      const body = request.body as any;
      const serverConfig = body?.config;
      validateServerConfig(serverConfig);
      const manager = getManager();
      await manager.registerOrUpdate(serverConfig);
      const server = manager.listServers().find((s: any) => s.id === serverConfig.id);
      return { ok: true, server };
    } catch (err: any) {
      return reply.code(400).send({ error: err.message });
    }
  });

  // ── POST /api/mcp-gateway/admin/servers/unregister ────────
  fastify.post('/admin/servers/unregister', async (request, reply) => {
    if (!requireAdmin(request)) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }
    try {
      const body = request.body as any;
      const serverId = body?.serverId;
      if (!serverId || typeof serverId !== 'string') {
        throw new Error('serverId is required');
      }
      const manager = getManager();
      manager.unregister(serverId);
      return { ok: true };
    } catch (err: any) {
      return reply.code(400).send({ error: err.message });
    }
  });

  // ── POST /api/mcp-gateway/admin/servers/start ─────────────
  fastify.post('/admin/servers/start', async (request, reply) => {
    if (!requireAdmin(request)) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }
    try {
      const body = request.body as any;
      const serverId = body?.serverId;
      if (!serverId || typeof serverId !== 'string') {
        throw new Error('serverId is required');
      }
      const manager = getManager();
      await manager.start(serverId);
      return { ok: true };
    } catch (err: any) {
      return reply.code(400).send({ error: err.message });
    }
  });

  // ── POST /api/mcp-gateway/admin/servers/stop ──────────────
  fastify.post('/admin/servers/stop', async (request, reply) => {
    if (!requireAdmin(request)) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }
    try {
      const body = request.body as any;
      const serverId = body?.serverId;
      if (!serverId || typeof serverId !== 'string') {
        throw new Error('serverId is required');
      }
      const manager = getManager();
      manager.stop(serverId);
      return { ok: true };
    } catch (err: any) {
      return reply.code(400).send({ error: err.message });
    }
  });

  // ── GET /api/mcp-gateway/user/servers ─────────────────────
  fastify.get('/user/servers', async (request, reply) => {
    try {
      const servers = await loadUserServers();
      const serversWithAuth = await Promise.all(
        servers.map(async (s) => {
          const authHeaders = await getServerAuthHeaders(s.id);
          return {
            ...s,
            authHeaders: authHeaders || s.authHeaders,
          };
        })
      );
      return { servers: serversWithAuth };
    } catch (err: any) {
      return reply.code(500).send({ error: `Failed to load user servers: ${err.message}` });
    }
  });

  // ── POST /api/mcp-gateway/user/servers ────────────────────
  fastify.post('/user/servers', async (request, reply) => {
    try {
      const body = request.body as any;
      const { name, description, tag, url, authRequired, authWebsite, authHeaders } = body;
      if (!name || !url) {
        return reply.code(400).send({ error: 'Missing required fields: name, url' });
      }
      const server = await addUserServer({ name, description, tag, url, authRequired, authWebsite, authHeaders });
      return reply.code(201).send({ server });
    } catch (err: any) {
      return reply.code(500).send({ error: `Failed to add user server: ${err.message}` });
    }
  });

  // ── GET /api/mcp-gateway/user/servers/:serverId ───────────
  fastify.get('/user/servers/:serverId', async (request, reply) => {
    try {
      const { serverId } = request.params as { serverId: string };
      const authHeaders = await getServerAuthHeaders(serverId);
      return { serverId, authHeaders };
    } catch (err: any) {
      return reply.code(500).send({ error: `Failed to get server auth headers: ${err.message}` });
    }
  });

  // ── PUT /api/mcp-gateway/user/servers/:serverId ───────────
  fastify.put('/user/servers/:serverId', async (request, reply) => {
    try {
      const { serverId } = request.params as { serverId: string };
      const body = request.body as any;
      const { name, description, tag, url, authRequired, authWebsite, authHeaders } = body;

      if (authHeaders !== undefined) {
        await setServerAuthHeaders(serverId, authHeaders);
        const manager = getManager();
        const existingConfig = manager.getServerConfig(serverId);
        if (existingConfig) {
          const updatedConfig = {
            ...existingConfig,
            auth: {
              ...(existingConfig.auth || {}),
              headers: {
                ...(existingConfig.auth?.headers || {}),
                ...authHeaders,
              },
            },
          };
          await manager.registerOrUpdate(updatedConfig);
        }
      }

      const updates: Record<string, any> = {};
      if (name !== undefined) updates.name = name;
      if (description !== undefined) updates.description = description;
      if (tag !== undefined) updates.tag = tag;
      if (url !== undefined) updates.url = url;
      if (authRequired !== undefined) updates.authRequired = authRequired;
      if (authWebsite !== undefined) updates.authWebsite = authWebsite;
      if (authHeaders !== undefined) updates.authHeaders = authHeaders;

      let server = null;
      if (Object.keys(updates).length > 0) {
        server = await updateUserServer(serverId, updates);
      }

      const persistedHeaders = await getServerAuthHeaders(serverId);
      return {
        server: server || { id: serverId, authHeaders: persistedHeaders },
        authHeaders: persistedHeaders,
      };
    } catch (err: any) {
      return reply.code(500).send({ error: `Failed to update server: ${err.message}` });
    }
  });

  // ── DELETE /api/mcp-gateway/user/servers/:serverId ────────
  fastify.delete('/user/servers/:serverId', async (request, reply) => {
    try {
      const { serverId } = request.params as { serverId: string };
      const removed = await removeUserServer(serverId);
      if (!removed) {
        return reply.code(404).send({ error: 'Server not found' });
      }
      return { success: true };
    } catch (err: any) {
      return reply.code(500).send({ error: `Failed to remove user server: ${err.message}` });
    }
  });
}

function validateServerConfig(serverConfig: any): void {
  if (!serverConfig || typeof serverConfig !== 'object') throw new Error('Invalid config payload');
  if (!serverConfig.id || typeof serverConfig.id !== 'string') throw new Error('config.id is required');
  if (!serverConfig.name || typeof serverConfig.name !== 'string') throw new Error('config.name is required');
  if (serverConfig.tag !== undefined && typeof serverConfig.tag !== 'string') {
    throw new Error('config.tag must be a string');
  }
  if (serverConfig.locale !== undefined && serverConfig.locale !== null && typeof serverConfig.locale !== 'string') {
    throw new Error('config.locale must be a string');
  }

  const type = serverConfig.type || 'stdio';
  if (!['stdio', 'streamable-http'].includes(type)) {
    throw new Error('config.type must be "stdio" or "streamable-http"');
  }

  if (type === 'stdio') {
    if (!serverConfig.command || typeof serverConfig.command !== 'string') {
      throw new Error('stdio config.command is required');
    }
    if (serverConfig.args && !Array.isArray(serverConfig.args)) {
      throw new Error('stdio config.args must be an array');
    }
  }

  if (type === 'streamable-http') {
    if (!serverConfig.url || typeof serverConfig.url !== 'string') {
      throw new Error('streamable-http config.url is required');
    }
  }
}
