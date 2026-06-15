import { NextResponse } from 'next/server';
import { getManager } from '@/lib/mcp-gateway/manager';
import config from '@/lib/mcp-gateway/config';

function requireAdmin(request: Request): boolean {
  if (!config.mcpAdminToken) return true;

  const auth = request.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  return token === config.mcpAdminToken;
}

/**
 * GET /api/mcp-gateway/admin/servers
 * List all registered servers with full config (admin only)
 */
export async function GET(request: Request) {
  if (!requireAdmin(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const manager = getManager();
  const servers = manager.listServers().map((s: any) => ({
    ...s,
    config: manager.getServerConfig(s.id),
  }));
  return NextResponse.json({ servers });
}
