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
import * as mcpStore from '../../../service/mcp-store';
import { registerTool, unregisterTool } from '../registry';
import type { ToolDefinition, RunToolContext } from '../types';

/** How often tool listings are re-fetched from the gateway. */
const REFRESH_TTL_MS = 5 * 60 * 1000;
/** Cap parallel tools/list calls per refresh (avoids stampeding remote MCPs). */
const DISCOVER_CONCURRENCY = 6;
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

/** Per-user refresh timestamps so one user's TTL does not block another's credentials. */
const lastRefreshByUser = new Map<string, number>();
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

async function listToolsForServer(
  serverId: string,
  requestOpts: Record<string, unknown>
): Promise<DiscoveredTool[]> {
  const manager = getManager();
  try {
    const result = await manager.sendRequest(serverId, 'tools/list', {}, 60_000, requestOpts);
    const tools: Array<{ name: string; description?: string; inputSchema?: any }> = result?.tools ?? [];
    return tools.map((t) => ({
      name: t.name,
      description: t.description ?? '',
      inputSchema: t.inputSchema ?? { type: 'object', properties: {} },
      serverId,
    }));
  } catch (err: any) {
    console.warn(`[agent-loop/mcp] list tools for "${serverId}" failed:`, err?.message ?? err);
    return [];
  }
}

async function discoverTools(userEmail?: string): Promise<DiscoveredTool[]> {
  const manager = getManager();
  await ensureManagerReady(manager);
  let servers = manager.listServers().filter((s) => s.enabled !== false);
  if (userEmail) {
    const allowed = await mcpStore.getAccessibleServerIds(userEmail);
    servers = servers.filter((s) => allowed.has(s.id));
  }
  const requestOpts = userEmail ? { userEmail } : {};
  const all: DiscoveredTool[] = [];
  for (let i = 0; i < servers.length; i += DISCOVER_CONCURRENCY) {
    const chunk = servers.slice(i, i + DISCOVER_CONCURRENCY);
    const batches = await Promise.all(chunk.map((s) => listToolsForServer(s.id, requestOpts)));
    for (const tools of batches) all.push(...tools);
  }
  return all;
}

/**
 * Refresh the set of registered MCP tools. Cheap when within TTL.
 * Safe to call on every run; failures leave previously registered tools intact.
 */
export async function refreshMcpTools(force = false, userEmail?: string): Promise<void> {
  const cacheKey = userEmail || '__global__';
  const lastRefresh = lastRefreshByUser.get(cacheKey) ?? 0;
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
  lastRefreshByUser.set(cacheKey, Date.now());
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
      const manager = getManager();
      const result = await manager.sendRequest(
        tool.serverId,
        'tools/call',
        { name: tool.name, arguments: args },
        CALL_TIMEOUT_MS,
        // Pass the run's user context so builtin services (e.g. Zotero MCP)
        // can resolve per-user configuration from the DB.
        { userEmail: ctx?.userEmail, projectId: ctx?.projectId }
      );
      return extractText(result);
    },
  });
}