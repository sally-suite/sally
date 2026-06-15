import { NextResponse } from 'next/server';
import { getManager } from '@/lib/mcp-gateway/manager';

/**
 * GET /api/mcp-gateway/servers
 * List all registered servers (public info)
 */
export async function GET() {
  const manager = getManager();
  return NextResponse.json({ servers: manager.listServers() });
}
