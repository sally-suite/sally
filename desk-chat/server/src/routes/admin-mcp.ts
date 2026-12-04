import { FastifyInstance } from 'fastify';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { getManager } from '../lib/mcp-gateway/manager';
import type { ServerConfig } from '../lib/mcp-gateway/manager';
import {
  loadUserServers,
  addUserServer,
  updateUserServer,
  removeUserServer,
} from '../lib/mcp-gateway/user-store';

/**
 * 桌面版管理后台 — MCP 服务管理路由。
 * 注册在 /api/admin 前缀下（见 routes/admin.ts）。
 *
 * 与企业版不同，桌面版的 MCP 配置持久化在本地文件：
 *  - 用户添加的 HTTP 服务：~/.Sally/mcp-user-servers.json（user-store）
 *  - config 来源的服务（含 stdio）：~/.Sally/config/mcp.json
 */

const APP_DIR = path.join(os.homedir(), '.Sally');
const MCP_CONFIG_PATH = path.join(APP_DIR, 'config', 'mcp.json');

async function readMcpConfigFile(): Promise<{ servers: any[] }> {
  try {
    const raw = await fs.readFile(MCP_CONFIG_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.servers)) return parsed;
  } catch {
    // missing or invalid → start fresh
  }
  return { servers: [] };
}

async function writeMcpConfigFile(config: { servers: any[] }): Promise<void> {
  await fs.mkdir(path.dirname(MCP_CONFIG_PATH), { recursive: true });
  const tmp = MCP_CONFIG_PATH + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(config, null, 2), 'utf-8');
  await fs.rename(tmp, MCP_CONFIG_PATH);
}

function pickDefined(obj: Record<string, any>, keys: string[]): Record<string, any> {
  const out: Record<string, any> = {};
  for (const k of keys) {
    if (obj[k] !== undefined) out[k] = obj[k];
  }
  return out;
}

export async function registerAdminMCPRoutes(fastify: FastifyInstance) {
  // ── GET /api/admin/mcp/servers ─────────────────────────────
  // 统一列表：builtin + config + user。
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
  // 新增外部 MCP 服务：streamable-http 或 stdio。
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
      const server = await addUserServer({
        name: name.trim(),
        description,
        tag: tag || 'default',
        url: url.trim(),
        authRequired,
        authWebsite,
        authHeaders,
      });
      return { code: 0, data: server };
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
      // 持久化到 mcp.json（config 来源），重启后仍可用
      const file = await readMcpConfigFile();
      file.servers.push({ ...serverConfig, source: 'config' });
      await writeMcpConfigFile(file);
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

    // 优先：用户添加的服务（mcp-user-servers.json）
    const updates = pickDefined(body, ['name', 'description', 'tag', 'url', 'authRequired', 'authWebsite', 'authHeaders']);
    const updatedUser = await updateUserServer(id, updates);
    if (updatedUser) {
      return { code: 0, data: updatedUser };
    }

    // 其次：config 来源（stdio / builtin）
    const file = await readMcpConfigFile();
    const idx = file.servers.findIndex((s) => s.id === id);
    if (idx === -1) {
      return { code: 1, message: 'Server not found' };
    }
    const merged = {
      ...file.servers[idx],
      ...pickDefined(body, ['name', 'description', 'tag', 'url', 'command', 'args', 'autoStart', 'enabled']),
    };
    if (body.authHeaders !== undefined) {
      merged.auth = { ...(merged.auth || {}), headers: { ...body.authHeaders } };
    }
    file.servers[idx] = merged;
    await writeMcpConfigFile(file);

    const manager = getManager();
    await manager.registerOrUpdate(merged as ServerConfig);
    return { code: 0, data: merged };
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

    // 优先：用户添加的服务
    const removedUser = await removeUserServer(serverId);
    if (removedUser) {
      return { code: 0, data: { ok: true } };
    }

    // 其次：config 来源
    const file = await readMcpConfigFile();
    const idx = file.servers.findIndex((s) => s.id === serverId);
    if (idx === -1) {
      return { code: 1, message: 'Server not found' };
    }
    file.servers.splice(idx, 1);
    await writeMcpConfigFile(file);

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
