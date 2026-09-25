/**
 * Server-side tool registry, modeled after the Harness tools capability seam:
 * each tool declares its schema and execution mode; the loop only ever talks to
 * the registry, never to concrete tools. Add real tools (MCP bridge, file, cli)
 * by registering here — the loop needs no changes.
 * @module services/agent-loop/registry
 */

import type { ServerTool, ToolDefinition } from './types';

const registry = new Map<string, ServerTool>();

export function registerTool(tool: ServerTool): void {
  registry.set(tool.definition.name, tool);
}

/** Remove a dynamically registered tool (e.g. an MCP server went away). */
export function unregisterTool(name: string): void {
  registry.delete(name);
}

export function getTool(name: string): ServerTool | undefined {
  return registry.get(name);
}

/**
 * Resolve the requested tool names to definitions. Supports one dynamic
 * wildcard: `'mcp:*'` expands to every registered MCP bridge tool
 * (names starting with `mcp__`). Unknown names are skipped with a warning.
 */
export function resolveTools(names: string[] = []): { definitions: ToolDefinition[]; known: string[] } {
  const definitions: ToolDefinition[] = [];
  const known: string[] = [];
  const expanded: string[] = [];
  for (const name of names) {
    if (name === 'mcp:*') {
      expanded.push(...[...registry.keys()].filter((n) => n.startsWith('mcp__')));
    } else {
      expanded.push(name);
    }
  }
  for (const name of expanded) {
    const tool = registry.get(name);
    if (tool) {
      definitions.push(tool.definition);
      known.push(name);
    } else {
      console.warn(`[agent-loop] requested tool "${name}" is not registered; skipped`);
    }
  }
  return { definitions, known };
}

// ── Built-in tools ──────────────────────────────────────────────────────────

registerTool({
  definition: {
    name: 'get_datetime',
    description: 'Get the current date and time on the server, in ISO-8601 and the server locale string.',
    parameters: { type: 'object', properties: {}, required: [] },
  },
  mode: 'server',
  execute: async () => {
    const now = new Date();
    return JSON.stringify({ iso: now.toISOString(), local: now.toString() });
  },
});

registerTool({
  definition: {
    name: 'calculator',
    description: 'Evaluate an arithmetic expression. Supports + - * / % and parentheses only.',
    parameters: {
      type: 'object',
      properties: {
        expression: { type: 'string', description: 'The arithmetic expression, e.g. "(1 + 2) * 3"' },
      },
      required: ['expression'],
    },
  },
  mode: 'server',
  execute: async (args) => {
    const expression = String(args.expression ?? '');
    if (!/^[0-9+\-*/().%\s]+$/.test(expression)) {
      return JSON.stringify({ error: 'expression contains disallowed characters' });
    }
    try {
      // Input is whitelisted to arithmetic characters above.
      // eslint-disable-next-line no-new-func
      const value = Function(`"use strict"; return (${expression});`)();
      return JSON.stringify({ expression, value });
    } catch (error: any) {
      return JSON.stringify({ expression, error: String(error?.message ?? error) });
    }
  },
});
