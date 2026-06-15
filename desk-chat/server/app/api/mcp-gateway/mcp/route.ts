import { NextRequest, NextResponse } from 'next/server';
import { getManager } from '@/lib/mcp-gateway/manager';
import MessageRouter from '@/lib/mcp-gateway/router';

export const maxDuration = 60;

const router = new MessageRouter();

function parseJsonRpcMessage(body: any): Record<string, any> | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  if (body.jsonrpc !== '2.0' || typeof body.method !== 'string') return null;
  return body;
}

function extractPassthroughAuthHeaders(req: NextRequest): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const [rawName, rawValue] of Object.entries(Object.fromEntries(req.headers))) {
    const name = String(rawName || '').toLowerCase();
    if (!name.startsWith('x-mcp-auth-')) continue;
    const target = name.slice('x-mcp-auth-'.length).trim().toLowerCase();
    if (!target) continue;
    headers[target] = Array.isArray(rawValue) ? rawValue.join(',') : String(rawValue);
  }
  return headers;
}

/**
 * POST /api/mcp-gateway/mcp
 * JSON-RPC endpoint for MCP gateway
 * This is the endpoint that MCPClient connects to (url + "/mcp")
 */
export async function POST(request: NextRequest) {
  try {
    const payload = await request.json();
    const passthroughAuthHeaders = extractPassthroughAuthHeaders(request);

    if (Array.isArray(payload)) {
      if (payload.length === 0) {
        return NextResponse.json(
          { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } },
          { status: 400 }
        );
      }
      const responses = await Promise.all(
        payload.map(async (msg) => {
          const parsed = parseJsonRpcMessage(msg);
          if (!parsed) {
            return { jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32600, message: 'Invalid Request' } };
          }
          try {
            return await router.route(parsed, { passthroughAuthHeaders });
          } catch (err: any) {
            return { jsonrpc: '2.0', id: parsed.id ?? null, error: { code: -32000, message: err.message } };
          }
        })
      );
      return NextResponse.json(responses);
    }

    const message = parseJsonRpcMessage(payload);
    if (!message) {
      return NextResponse.json(
        { jsonrpc: '2.0', id: payload?.id ?? null, error: { code: -32600, message: 'Invalid Request' } },
        { status: 400 }
      );
    }

    const response = await router.route(message, { passthroughAuthHeaders });
    return NextResponse.json(response);
  } catch (err: any) {
    return NextResponse.json(
      { jsonrpc: '2.0', id: null, error: { code: -32700, message: `Parse error: ${err.message}` } },
      { status: 400 }
    );
  }
}


export async function GET(request: NextRequest) {
  try {
    const payload = await request.json();
    const passthroughAuthHeaders = extractPassthroughAuthHeaders(request);

    if (Array.isArray(payload)) {
      if (payload.length === 0) {
        return NextResponse.json(
          { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } },
          { status: 400 }
        );
      }
      const responses = await Promise.all(
        payload.map(async (msg) => {
          const parsed = parseJsonRpcMessage(msg);
          if (!parsed) {
            return { jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32600, message: 'Invalid Request' } };
          }
          try {
            return await router.route(parsed, { passthroughAuthHeaders });
          } catch (err: any) {
            return { jsonrpc: '2.0', id: parsed.id ?? null, error: { code: -32000, message: err.message } };
          }
        })
      );
      return NextResponse.json(responses);
    }

    const message = parseJsonRpcMessage(payload);
    if (!message) {
      return NextResponse.json(
        { jsonrpc: '2.0', id: payload?.id ?? null, error: { code: -32600, message: 'Invalid Request' } },
        { status: 400 }
      );
    }

    const response = await router.route(message, { passthroughAuthHeaders });
    return NextResponse.json(response);
  } catch (err: any) {
    return NextResponse.json(
      { jsonrpc: '2.0', id: null, error: { code: -32700, message: `Parse error: ${err.message}` } },
      { status: 400 }
    );
  }
}
