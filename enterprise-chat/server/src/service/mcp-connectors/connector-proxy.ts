import { v4 as uuidv4 } from 'uuid';
import config from '../../lib/mcp-gateway/config';
import { connectorServerId } from './adapter';
import { getConnectorDetail } from './catalog';
import { buildResolvedHttpConfig } from './runtime';
import {
  getConnectorAuthStatus,
  listEnabledConnectorIds,
} from './user-state';

const PASSTHROUGH_ALLOWED = new Set(config.passthroughAuthHeaders);

export const CONNECTOR_ID_PREFIX = 'connector:';

export function parseConnectorServerId(serverId: string): string | null {
  if (!serverId?.startsWith(CONNECTOR_ID_PREFIX)) return null;
  return serverId.slice(CONNECTOR_ID_PREFIX.length);
}

function sanitizePassthrough(headers: Record<string, string> | undefined): Record<string, string> {
  if (!headers || typeof headers !== 'object') return {};
  const out: Record<string, string> = {};
  for (const [rawName, rawValue] of Object.entries(headers)) {
    let name = String(rawName || '').trim().toLowerCase();
    if (name === 'apikey' || name === 'x-apikey') name = 'x-api-key';
    if (!PASSTHROUGH_ALLOWED.has(name)) continue;
    if (rawValue === undefined || rawValue === null) continue;
    out[name] = String(rawValue);
  }
  return out;
}

async function readJsonRpcFromSse(response: Response, requestId: string): Promise<any> {
  const text = await response.text();
  const events = text.split('\n\n');
  for (const eventBlock of events) {
    const dataLines = eventBlock
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim())
      .filter(Boolean);
    if (dataLines.length === 0) continue;
    const dataText = dataLines.join('\n');
    if (dataText === '[DONE]') continue;
    try {
      const parsed = JSON.parse(dataText);
      if (!parsed || parsed.jsonrpc !== '2.0') continue;
      if (parsed.id !== undefined && parsed.id !== null && String(parsed.id) !== String(requestId)) {
        continue;
      }
      return parsed;
    } catch {
      /* skip */
    }
  }
  throw new Error(`Invalid SSE JSON-RPC response: ${text.slice(0, 300)}`);
}

export async function listMarketplaceServersForUser(userEmail: string) {
  const ids = await listEnabledConnectorIds(userEmail);
  const servers: any[] = [];
  for (const connectorId of ids) {
    const detail = await getConnectorDetail(connectorId, undefined, userEmail);
    if (!detail || detail.runtime === 'desk_client_only') continue;
    const authStatus = await getConnectorAuthStatus(connectorId, userEmail);
    const status =
      authStatus === 'connected' ? 'connected' : authStatus === 'pending' ? 'error' : 'stopped';
    servers.push({
      id: connectorServerId(connectorId),
      name: detail.name,
      description: detail.description || '',
      tag: 'Marketplace',
      locale: null,
      type: 'streamable-http',
      status,
      capabilities: null,
      enabled: true,
      authRequired: detail.authRequired,
      authWebsite: detail.authWebsite,
      source: 'catalog',
    });
  }
  return servers;
}

export async function sendMarketplaceConnectorRequest(
  userEmail: string,
  serverId: string,
  method: string,
  params: Record<string, any> | undefined,
  options: {
    passthroughAuthHeaders?: Record<string, string>;
    timeout?: number;
  } = {}
): Promise<any> {
  const connectorId = parseConnectorServerId(serverId);
  if (!connectorId) throw new Error(`Invalid marketplace server id "${serverId}"`);

  const resolved = await buildResolvedHttpConfig(connectorId, userEmail);
  if (!resolved) {
    throw new Error(
      `Connector "${connectorId}" is not available on server (desktop-only or missing template)`
    );
  }
  if (!resolved.url) {
    throw new Error(`Connector "${connectorId}" requires credentials before use`);
  }

  const id = uuidv4();
  const body = { jsonrpc: '2.0' as const, id, method, params: params ?? {} };
  const timeout = resolved.timeout ?? options.timeout ?? 30_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  const passthrough = sanitizePassthrough(options.passthroughAuthHeaders);

  try {
    const response = await fetch(resolved.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        ...resolved.headers,
        ...passthrough,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`HTTP ${response.status}: ${text.slice(0, 300)}`);
    }

    const contentType = String(response.headers.get('content-type') || '').toLowerCase();
    const payload = contentType.includes('text/event-stream')
      ? await readJsonRpcFromSse(response, id)
      : await response.json();
    if (!payload || payload.jsonrpc !== '2.0') {
      throw new Error('Invalid JSON-RPC response from remote connector');
    }
    if (payload.error) {
      throw new Error(`MCP error ${payload.error.code}: ${payload.error.message}`);
    }
    return payload.result;
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error(`Request "${method}" to "${serverId}" timed out`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}