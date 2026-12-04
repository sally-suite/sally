import { FastifyInstance } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import { getManager } from '../lib/mcp-gateway/manager';
import type { ServerConfig } from '../lib/mcp-gateway/manager';
import {
  loadUserServers,
  updateUserServer,
  removeUserServer,
} from '../lib/mcp-gateway/user-store';
import * as mcpStore from '../service/mcp-store';
import { defaultAuthModeForNewServer, sanitizeCatalogConfig } from '../lib/mcp-gateway/auth-mode';

/**
 * Admin MCP-management routes. Registered inside the admin plugin so they
 * inherit the /api/admin/* isAdmin guard (see routes/admin.ts).
 *
 * Unlike /api/mcp-gateway/admin/* (which require the separate MCP_ADMIN_TOKEN),
 * these endpoints are authenticated with the standard admin JWT used by the
 * admin web UI. They wrap the existing MCPServerManager + user-store, and
 * expose both builtin and user/config-defined servers in a single list.
 *
 * Persistence is backed by the `mcp_servers` database table (single source of
 * truth), so all instances in a multi-instance deployment share the same MCP
 * configuration.
 */

function pickDefined(obj: Record<string, any>, keys: string[]): Record<string, any> {
  const out: Record<string, any> = {};
  for (const k of keys) {
    if (obj[k] !== undefined) out[k] = obj[k];
  }
  return out;
}

export async function registerAdminMCPRoutes(fastify: FastifyInstance) {
  // ── GET /api/admin/mcp/servers ─────────────────────────────
  // Unified list of builtin + config-defined + user-added servers.
  fastify.get('/mcp/servers', async () => {
    const manager = getManager();
    const listed = manager.listServers();
    const userServers = await loadUserServers();

    const byId = new Map<string, any>();
    for (const item of listed) {
      byId.set(item.id, {
        ...item,
        source: item.type === 'builtin' ? 'builtin' : 'config',
        config: manager.getServerConfig(item.id),
      });
    }
    for (const us of userServers) {
      const existing = byId.get(us.id);
      if (existing) {
        existing.source = 'user';
        existing.userConfig = us;
        existing.config = existing.config || {};
        if (us.url) existing.url = us.url;
      } else {
        byId.set(us.id, {
          id: us.id,
          name: us.name,
          description: us.description,
          tag: us.tag || 'default',
          locale: us.locale ?? null,
          type: 'streamable-http',
          status: 'stopped',
          capabilities: null,
          authRequired: us.authRequired,
          authWebsite: us.authWebsite,
          url: us.url,
          source: 'user',
          config: {
            id: us.id,
            name: us.name,
            description: us.description,
            tag: us.tag,
            type: 'streamable-http',
            url: us.url,
            authRequired: us.authRequired,
            authWebsite: us.authWebsite,
          },
          userConfig: us,
        });
      }
    }

    return { code: 0, data: { list: Array.from(byId.values()) } };
  });

  // ── POST /api/admin/mcp/servers ────────────────────────────
  // Add a new external MCP server.
  //   streamable-http: { type, name, url, tag?, description?, authRequired?, authWebsite?, authHeaders? }
  //   stdio:          { type, name, command, args?[], tag?, description?, autoStart? }
  fastify.post('/mcp/servers', async (request) => {
    const body = (request.body as any) || {};
    const { name, tag, description, type, url, command, args, authRequired, authWebsite, authHeaders, autoStart } = body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      return { code: 1, message: 'name is required' };
    }
    const serverType = type || (url ? 'streamable-http' : command ? 'stdio' : '');

    if (serverType === 'streamable-http') {
      if (!url || typeof url !== 'string' || !url.trim()) {
        return { code: 1, message: 'streamable-http requires url' };
      }
      const authMode = defaultAuthModeForNewServer(!!authRequired, authHeaders);
      if (authMode === 'user' && authHeaders && Object.keys(authHeaders).length > 0) {
        return {
          code: 1,
          message: 'Per-user API keys cannot be set in admin. Use authRequired + authWebsite; users configure keys in the client.',
        };
      }
      const id = `http-${uuidv4()}`;
      const serverConfig: ServerConfig = sanitizeCatalogConfig({
        id,
        name: name.trim(),
        description,
        tag: tag || 'default',
        type: 'streamable-http',
        url: url.trim(),
        authRequired: !!authRequired,
        authWebsite,
        authMode,
        auth: authMode === 'org' && authHeaders ? { headers: { ...authHeaders } } : undefined,
        autoStart: true,
        enabled: true,
      });
      const manager = getManager();
      await mcpStore.upsertServer(serverConfig, 'config', null);
      await manager.registerOrUpdate(serverConfig);
      return { code: 0, data: serverConfig };
    }

    if (serverType === 'stdio') {
      if (!command || typeof command !== 'string' || !command.trim()) {
        return { code: 1, message: 'stdio requires command' };
      }
      const id = `stdio-${uuidv4()}`;
      const serverConfig: ServerConfig = {
        id,
        name: name.trim(),
        description,
        tag: tag || 'default',
        type: 'stdio',
        command: command.trim(),
        args: Array.isArray(args) ? args.filter((a: any) => typeof a === 'string') : [],
        autoStart: autoStart !== false,
        enabled: true,
      };
      const manager = getManager();
      await manager.registerOrUpdate(serverConfig);
      await mcpStore.upsertServer(serverConfig, 'config', null);
      return { code: 0, data: serverConfig };
    }

    return { code: 1, message: 'Unsupported MCP server type' };
  });

  // ── POST /api/admin/mcp/servers/update ─────────────────────
  fastify.post('/mcp/servers/update', async (request) => {
    const body = (request.body as any) || {};
    const { id } = body;
    if (!id || typeof id !== 'string') {
      return { code: 1, message: 'id is required' };
    }

    const updates = pickDefined(body, [
      'name', 'description', 'tag', 'url', 'authRequired', 'authWebsite',
    ]);

    const updatedUser = await updateUserServer(id, updates);
    if (updatedUser) {
      return { code: 0, data: updatedUser };
    }

    // Fall back to config-defined servers (stdio / builtin / streamable-http).
    const all = await mcpStore.loadAllServerConfigs();
    const existing = all.find((s) => s.id === id);
    if (!existing) {
      return { code: 1, message: 'Server not found' };
    }
    const merged: ServerConfig = {
      ...existing,
      ...pickDefined(body, [
        'name', 'description', 'tag', 'url', 'command', 'args', 'autoStart', 'enabled',
        'authRequired', 'authWebsite',
      ]),
    };
    if (body.authHeaders !== undefined) {
      const mode = defaultAuthModeForNewServer(merged.authRequired, body.authHeaders);
      if (mode === 'user' && Object.keys(body.authHeaders || {}).length > 0) {
        return { code: 1, message: 'Use per-user credentials in the client, not admin authHeaders.' };
      }
      await mcpStore.setOrgAuthHeaders(id, body.authHeaders);
      merged.authMode = 'org';
    }
    const manager = getManager();
    const stored = sanitizeCatalogConfig(merged);
    await mcpStore.upsertServer(stored, existing.type === 'builtin' ? 'builtin' : 'config', null);
    await manager.registerOrUpdate(stored);
    return { code: 0, data: stored };
  });

  // ── POST /api/admin/mcp/servers/start ──────────────────────
  fastify.post('/mcp/servers/start', async (request) => {
    const body = (request.body as any) || {};
    const { serverId } = body;
    if (!serverId || typeof serverId !== 'string') {
      return { code: 1, message: 'serverId is required' };
    }
    const manager = getManager();
    await manager.start(serverId);
    return { code: 0, data: { ok: true } };
  });

  // ── POST /api/admin/mcp/servers/stop ───────────────────────
  fastify.post('/mcp/servers/stop', async (request) => {
    const body = (request.body as any) || {};
    const { serverId } = body;
    if (!serverId || typeof serverId !== 'string') {
      return { code: 1, message: 'serverId is required' };
    }
    const manager = getManager();
    manager.stop(serverId);
    return { code: 0, data: { ok: true } };
  });

  // ── POST /api/admin/mcp/servers/remove ─────────────────────
  fastify.post('/mcp/servers/remove', async (request) => {
    const body = (request.body as any) || {};
    const { serverId } = body;
    if (!serverId || typeof serverId !== 'string') {
      return { code: 1, message: 'serverId is required' };
    }

    // Prefer user servers (persisted in mcp-user-servers.json).
    const removedUser = await removeUserServer(serverId);
    if (removedUser) {
      return { code: 0, data: { ok: true } };
    }

    // Otherwise remove a config-defined server from the database.
    const removed = await mcpStore.removeServer(serverId);
    if (!removed) {
      return { code: 1, message: 'Server not found' };
    }
    const manager = getManager();
    try {
      manager.unregister(serverId);
    } catch {
      // Not registered — ignore.
    }
    return { code: 0, data: { ok: true } };
  });

  // ── GET /api/admin/mcp/servers/:serverId/tools ─────────────
  fastify.get('/mcp/servers/:serverId/tools', async (request, reply) => {
    const { serverId } = request.params as { serverId: string };
    const manager = getManager();
    try {
      const result = await manager.sendRequest(serverId, 'tools/list', {});
      return { code: 0, data: result };
    } catch (err: any) {
      return reply.code(500).send({ code: 1, message: err.message });
    }
  });
}
