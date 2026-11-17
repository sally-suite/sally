/**
 * MCP bridge: exposes MCP Gateway tools as server-side agent-loop tools.
 *
 * The gateway (lib/mcp-gateway/manager.ts) runs in the same process, so we
 * call it in-process instead of going through the browser's MCPRegistry or
 * an HTTP self-call. Tools are registered dynamically as
 * `mcp__<serverId>__<toolName>` (Claude Code naming convention) and refreshed
 * lazily with a TTL; `mcp:*` in a run's tool list expands to all of them.
 * @module services/agent-loop/tools/mcp
 */

import { getManager } from '../../../lib/mcp-gateway/manager';
import {
  listMarketplaceServersForUser,
  parseConnectorServerId,
  sendMarketplaceConnectorRequest,
} from '../../../service/mcp-connectors/connector-proxy';
import { registerTool, unregisterTool } from '../registry';
import type { ToolDefinition, RunToolContext } from '../types';

/** How often tool listings are re-fetched from the gateway. */
const REFRESH_TTL_MS = 5 * 60 * 1000;
/** Per-call timeout, aligned with the frontend MCPRegistry requestTimeout (300s). */
const CALL_TIMEOUT_MS = 180_000;

interface DiscoveredTool {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
  serverId: string;
}

let lastRefresh = 0;
const registeredNames = new Set<string>();

/**
 * getManager() kicks off builtin/user server registration in the background
 * without exposing a ready promise, so on first use we briefly wait for the
 * server list to become non-empty. Capped so a genuinely empty config does
 * not stall runs.
 */
async function ensureManagerReady(manager: ReturnType<typeof getManager>): Promise<void> {
  const deadline = Date.now() + 5_000;
  while (manager.listServers().length === 0 && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

function toolLocalName(serverId: string, toolName: string): string {
  return `mcp__${serverId}__${toolName}`;
}

/** Extract plain text from an MCP tools/call result (same as frontend adapter). */
function extractText(result: any): string {
  const content: Array<{ type: string; text?: string }> = result?.content ?? [];
  const text = content
    .filter((c) => c.type === 'text')
    .map((c) => c.text ?? '')
    .join('\n');
  return text || JSON.stringify(result);
}

async function mcpJsonRequest(
  serverId: string,
  method: string,
  params: Record<string, unknown>,
  userEmail?: string,
  projectId?: string,
  timeoutMs = 60_000
): Promise<any> {
  const manager = getManager();
  if (parseConnectorServerId(serverId) && userEmail) {
    return sendMarketplaceConnectorRequest(userEmail, serverId, method, params, {
      timeout: timeoutMs,
    });
  }
  return manager.sendRequest(serverId, method, params, timeoutMs, { userEmail, projectId });
}

async function discoverTools(userEmail?: string): Promise<DiscoveredTool[]> {
  const manager = getManager();
  await ensureManagerReady(manager);
  const builtin = manager
    .listServers()
    .filter((s) => s.enabled !== false && !String(s.id).startsWith('connector:'));
  const catalog = userEmail ? await listMarketplaceServersForUser(userEmail) : [];
  const servers = [...builtin, ...catalog];
  const all: DiscoveredTool[] = [];
  await Promise.allSettled(
    servers.map(async (server) => {
      try {
        const result = await mcpJsonRequest(server.id, 'tools/list', {}, userEmail);
        const tools: Array<{ name: string; description?: string; inputSchema?: any }> = result?.tools ?? [];
        for (const t of tools) {
          all.push({
            name: t.name,
            description: t.description ?? '',
            inputSchema: t.inputSchema ?? { type: 'object', properties: {} },
            serverId: server.id,
          });
        }
      } catch (err: any) {
        console.warn(`[agent-loop/mcp] list tools for "${server.id}" failed:`, err?.message ?? err);
      }
    })
  );
  return all;
}

/**
 * Refresh the set of registered MCP tools. Cheap when within TTL.
 * Safe to call on every run; failures leave previously registered tools intact.
 */
export async function refreshMcpTools(force = false, userEmail?: string): Promise<void> {
  if (!force && Date.now() - lastRefresh < REFRESH_TTL_MS) return;
  const tools = await discoverTools(userEmail);
  const fresh = new Set<string>();
  for (const tool of tools) {
    const name = toolLocalName(tool.serverId, tool.name);
    fresh.add(name);
    if (!registeredNames.has(name)) {
      registerMcpBridgeTool(tool);
      registeredNames.add(name);
    }
  }
  // Unregister tools whose server/tool disappeared since last refresh.
  for (const name of registeredNames) {
    if (!fresh.has(name)) {
      unregisterTool(name);
      registeredNames.delete(name);
    }
  }
  lastRefresh = Date.now();
}

function registerMcpBridgeTool(tool: DiscoveredTool): void {
  const name = toolLocalName(tool.serverId, tool.name);
  const definition: ToolDefinition = {
    name,
    description: tool.description || `MCP tool "${tool.name}" from server "${tool.serverId}".`,
    parameters: tool.inputSchema,
  };
  registerTool({
    definition,
    mode: 'server',
    execute: async (args, _signal, _ui, ctx) => {
      const result = await mcpJsonRequest(
        tool.serverId,
        'tools/call',
        { name: tool.name, arguments: args },
        ctx?.userEmail,
        ctx?.projectId,
        CALL_TIMEOUT_MS
      );
      return extractText(result);
    },
  });
}