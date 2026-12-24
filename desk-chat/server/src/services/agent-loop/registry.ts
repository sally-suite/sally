/**
 * Server-side tool registry, modeled after the Harness tools capability seam:
 * each tool declares its schema and execution mode; the loop only ever talks to
 * the registry, never to concrete tools. Add real tools (MCP bridge, file, cli)
 * by registering here — the loop needs no changes.
 * @module services/agent-loop/registry
 */

import type { ServerTool, ToolDefinition } from './types';
import { DEFAULT_TOOLS, type DynamicState } from './dynamic-state';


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

/** Full catalog of registered tools (name + description), for siege `tool search`. */
export function listCatalog(pool?: string[]): { name: string; description: string }[] {
  let tools = [...registry.values()].map((t) => ({
    name: t.definition.name,
    description: t.definition.description,
  }));
  if (pool && pool.length > 0) {
    const poolSet = new Set(pool);
    tools = tools.filter((t) => poolSet.has(t.name) || t.name.startsWith('mcp__'));
  }
  return tools;
}

/**
 * Resolve the tool definitions for a run under lazy loading:
 * - the DEFAULT_TOOLS (intersected with the pool) are always installed
 * - `siege` is always included (the meta-management entry point)
 * - remaining pool tools are only exposed once installed via siege
 * - `mcp:*` in the pool expands to registered MCP bridge tools, which join
 *   the lazy pool like any other tool
 *
 * Mirrors the frontend ChatPluginBase.buildTools behavior.
 */
export function resolveToolsForSession(
  pool: string[],
  state: DynamicState,
): { definitions: ToolDefinition[]; installed: string[]; available: string[] } {
  // Expand mcp:* and drop unknown names.
  const expanded: string[] = [];
  for (const name of pool) {
    if (name === 'mcp:*') {
      expanded.push(...[...registry.keys()].filter((n) => n.startsWith('mcp__')));
    } else if (name !== 'siege' && registry.has(name)) {
      expanded.push(name);
    } else if (name !== 'siege' && name !== 'mcp:*') {
      console.warn(`[agent-loop] pool tool "${name}" is not registered; skipped`);
    }
  }
  // Dedupe, keep pool order.
  const poolTools = [...new Set(expanded)];
  const poolSet = new Set(poolTools);

  // Defaults: explicit always-on names, intersected with the pool (a default
  // the caller did not include stays hidden; pool order is irrelevant).
  const defaultNames = DEFAULT_TOOLS.filter((n) => poolSet.has(n));
  const lazyNames = poolTools.filter((n) => !defaultNames.includes(n));

  const installedSet = new Set<string>([...defaultNames, ...state.dynamicTools]);
  // Only expose installed dynamic tools that still exist in the registry.
  for (const name of [...installedSet]) {
    if (!registry.has(name)) installedSet.delete(name);
  }

  const definitions: ToolDefinition[] = [];
  for (const name of registry.keys()) {
    if (installedSet.has(name)) {
      definitions.push(registry.get(name)!.definition);
    }
  }
  // siege must always be executable even if a caller forgot to add it to the pool.
  const siege = registry.get('siege');
  if (siege && !definitions.some((d) => d.name === 'siege')) {
    definitions.push(siege.definition);
  }

  const available = lazyNames.filter((n) => registry.has(n) && !installedSet.has(n));
  const installed = [...installedSet];
  console.log(
    `[agent-loop] resolveToolsForSession: pool=${poolTools.length} ` +
    `defaults=[${defaultNames.join(',')}] ` +
    `state.dynamicTools=[${state.dynamicTools.join(',')}] ` +
    `installed=${installed.length} [${installed.join(',')}] ` +
    `available=${available.length}`
  );
  return { definitions, installed, available };
}

/**
 * System-prompt section describing the tool registry state, ported from the
 * frontend ChatPluginBase.buildToolRegistryInstruction. Rebuilt by the loop
 * whenever siege changes the installed set mid-run.
 */
export function buildRegistryInstruction(args: {
  installed: { name: string; description: string }[];
  available: { name: string; description: string }[];
  skillCatalog: { name: string; description: string }[];
  skillsDir: string;
  /** Project-level skills (`<project root>/skills`); empty/absent when no project is open. */
  projectSkillCatalog?: { name: string; description: string }[];
  projectSkillsDir?: string | null;
}): string {
  const {
    installed,
    available,
    skillCatalog,
    skillsDir,
    projectSkillCatalog = [],
    projectSkillsDir = null,
  } = args;
  const sections: string[] = [];

  // Skills are pre-installed on disk; the model reads SKILL.md on demand.
  const describeCatalog = (list: { name: string; description: string }[]) =>
    list.map((s) => `- ${s.name}: ${s.description.split('\n')[0].slice(0, 160)}`).join('\n');

  const skillSections: string[] = ['## Skills'];
  if (projectSkillsDir) {
    skillSections.push(
      `### Project skills (${projectSkillsDir}):\n` +
      (projectSkillCatalog.length > 0 ? describeCatalog(projectSkillCatalog) : 'No project skills yet.')
    );
  }
  skillSections.push(
    `### Global skills (${skillsDir}):\n` +
    (skillCatalog.length > 0 ? describeCatalog(skillCatalog) : 'No global skills installed yet.')
  );
  skillSections.push(
    `**HOW TO USE SKILLS**:\n` +
    (projectSkillsDir
      ? `- Project-level skills take precedence over global skills with the same name.\n`
      : '') +
    `- Skills are pre-installed on disk; there is no install step. When a skill's trigger description matches the task, read its instructions with \`file_read\` at \`<skills dir>/<skill-name>/SKILL.md\` and follow them. Helper scripts live under \`<skills dir>/<skill-name>/scripts/\` and are run with \`shell\`.\n` +
    `- If no local skill matches, use \`siege "skill search <query>"\` to look on SkillHub, then \`siege "skill install <name>"\` to download it into ${skillsDir}.\n` +
    (projectSkillsDir
      ? `- To create a skill, follow PROJECT MEMORY & SKILL CAPTURE: project-level skill lives at \`${projectSkillsDir}/<skill-name>/SKILL.md\`, global skill at \`${skillsDir}/<skill-name>/SKILL.md\`.\n`
      : '') +
    `- If the client prompt mentions \`run_cli\` or \`{{SKILLS_DIR}}\`: on this server use \`shell\` instead of \`run_cli\`, and the skills directory is \`${skillsDir}\`.`
  );
  sections.push(skillSections.join('\n\n'));

  const installedDesc = installed.map((t) => `*${t.name}*: ${t.description}`).join('\n') || 'None';
  const availableDesc = available.map((t) => `*${t.name}*: ${t.description}`).join('\n') || 'None';

  sections.push(`## Tool Registry State:\n- Installed tools: ${installedDesc}\n- Available tools not installed: ${availableDesc}\n\n**IMPORTANT RULES**:\n- Only call tools in the installed list directly.\n- For a tool that is not installed, call \`siege "tool install <name>"\` first.\n- Do not uninstall tools unless the user explicitly asks or the system needs to free capacity.\n- The host may auto-uninstall the least recently used tool if the installed tool cap is reached.`);

  return sections.join('\n\n');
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
