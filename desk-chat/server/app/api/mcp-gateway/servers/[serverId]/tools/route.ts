import { NextRequest, NextResponse } from 'next/server';
import { getManager } from '@/lib/mcp-gateway/manager';

/**
 * GET /api/mcp-gateway/servers/:serverId/tools
 * List tools from a specific MCP server
 */
export async function GET(
  _request: NextRequest,
   { params }: { params: Promise<{ serverId: string }> }
) {
  const manager = getManager();
  const { serverId } = await params;

  try {
    const result = await manager.sendRequest(serverId, 'tools/list', {});
    return NextResponse.json({ serverId, ...result });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
