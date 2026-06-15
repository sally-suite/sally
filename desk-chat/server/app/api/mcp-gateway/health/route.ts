import { NextResponse } from 'next/server';
import { getManager } from '@/lib/mcp-gateway/manager';

/**
 * GET /api/mcp-gateway/health
 * Health check endpoint
 */
export async function GET() {
  const manager = getManager();
  return NextResponse.json({ status: 'ok', servers: manager.listServers() });
}
