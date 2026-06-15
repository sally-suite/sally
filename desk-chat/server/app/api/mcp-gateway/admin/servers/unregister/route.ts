import { NextRequest, NextResponse } from 'next/server';
import { getManager } from '@/lib/mcp-gateway/manager';
import config from '@/lib/mcp-gateway/config';

function requireAdmin(request: Request): boolean {
  if (!config.mcpAdminToken) return true;
  const auth = request.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  return token === config.mcpAdminToken;
}

/**
 * POST /api/mcp-gateway/admin/servers/unregister
 * Unregister an MCP server (admin only)
 */
export async function POST(request: NextRequest) {
  if (!requireAdmin(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const serverId = body?.serverId;
    if (!serverId || typeof serverId !== 'string') {
      throw new Error('serverId is required');
    }
    const manager = getManager();
    manager.unregister(serverId);
    return NextResponse.json({ ok: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
