import { NextResponse } from 'next/server';

/**
 * GET /api/mcp-gateway
 * MCP Gateway API root - returns API information
 */
export async function GET() {
  return NextResponse.json({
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
  });
}
