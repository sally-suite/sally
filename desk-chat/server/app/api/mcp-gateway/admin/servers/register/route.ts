import { NextRequest, NextResponse } from 'next/server';
import { getManager } from '@/lib/mcp-gateway/manager';
import config from '@/lib/mcp-gateway/config';

function requireAdmin(request: Request): boolean {
  if (!config.mcpAdminToken) return true;
  const auth = request.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  return token === config.mcpAdminToken;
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

/**
 * POST /api/mcp-gateway/admin/servers/register
 * Register a new MCP server (admin only)
 */
export async function POST(request: NextRequest) {
  if (!requireAdmin(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const serverConfig = body?.config;
    validateServerConfig(serverConfig);
    const manager = getManager();
    await manager.registerOrUpdate(serverConfig);
    const server = manager.listServers().find((s: any) => s.id === serverConfig.id);
    return NextResponse.json({ ok: true, server });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
