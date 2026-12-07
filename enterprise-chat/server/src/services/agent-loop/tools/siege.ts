/**
 * Server-side siege meta-management tool: lazy tool install/uninstall,
 * skill discovery + SkillHub download, memory notes, and help.
 *
 * Skills are PRE-INSTALLED on disk (~/.Sally/skills/<name>/SKILL.md + resources):
 * there is no context-injection step. The loop injects a skill catalog (name +
 * description) into the system prompt; when a skill matches, the model reads
 * its SKILL.md with file_read and runs its scripts via shell. `skill install`
 * only means "download from SkillHub into the local directory".
 *
 * Data sources:
 * - tools: this module's agent-loop registry (listCatalog)
 * - skills: ~/.Sally/skills/<name>/, SkillHub download on install
 * - memory: per-user, the user_memories DB table via service/memories
 *   (legacy MEMORIES_DIR files merged read-only for compatibility)
 * @module services/agent-loop/tools/siege
 */

import { registerTool } from '../registry';
import {
  touchDynamicTool,
  installDynamicTool,
  uninstallDynamicTool,
  getDynamicState,
  DEFAULT_TOOLS,
} from '../dynamic-state';
import {
  PROFILE_KEY,
  genMemoryName,
} from '../../../service/memories-dir';
import {
  listUserMemories,
  readUserMemory,
  writeUserMemory,
  deleteUserMemory,
  type MemoryNote,
} from '../../../service/memories';
import {
  listDirSkills,
  findDirSkill,
  deleteDirSkill,
  ensureSkillsDir,
  SKILLS_DIR,
} from '../../../service/skills-dir';
import { searchSkillhub, installSkillhubSkill } from '../../../service/skillhub-core';

// ── command parser (ported from chat-list/tools/siege/parser.ts) ──

interface SiegeCommand {
  type: 'tool' | 'skill' | 'task' | 'memory' | 'session' | 'help';
  action: string;
  args: string[];
}

function splitCommandArgs(command: string): string[] {
  const args: string[] = [];
  let current = '';
  let inDoubleQuotes = false;
  let inSingleQuotes = false;
  for (let i = 0; i < command.length; i++) {
    const char = command[i];
    if (char === '\\' && (inDoubleQuotes || inSingleQuotes) && i + 1 < command.length) {
      const next = command[i + 1];
      if (next === '"' || next === "'" || next === '\\') {
        current += next;
        i++;
        continue;
      }
    }
    if (char === '"' && !inSingleQuotes) {
      inDoubleQuotes = !inDoubleQuotes;
    } else if (char === "'" && !inDoubleQuotes) {
      inSingleQuotes = !inSingleQuotes;
    } else if (/\s/.test(char) && !inDoubleQuotes && !inSingleQuotes) {
      if (current) {
        args.push(current);
        current = '';
      }
    } else {
      current += char;
    }
  }
  if (current) args.push(current);
  return args;
}

function parseCommand(command: string): SiegeCommand {
  const parts = splitCommandArgs(command);
  if (parts.length === 0) return { type: 'help', action: '', args: [] };
  const type = parts[0].toLowerCase() as SiegeCommand['type'];
  const action = parts[1]?.toLowerCase() || '';
  return { type, action, args: parts.slice(2) };
}

// ── memory helpers (per-user, DB-backed via service/memories) ──

const parseFlags = (args: string[]): { positional: string[]; tags?: string[]; limit?: number } => {
  const positional: string[] = [];
  let tags: string[] | undefined;
  let limit: number | undefined;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--tags') {
      tags = (args[i + 1] || '').split(',').map((t) => t.trim()).filter(Boolean);
      i++;
    } else if (args[i] === '--limit') {
      const n = parseInt(args[i + 1], 10);
      if (!isNaN(n) && n > 0) limit = n;
      i++;
    } else {
      positional.push(args[i]);
    }
  }
  return { positional, tags, limit };
};

const sortByDateDesc = (list: MemoryNote[]): MemoryNote[] =>
  [...list].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

const formatDate = (iso?: string): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return (iso || '').slice(0, 10);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const formatLine = (index: number, m: MemoryNote): string => {
  const title = m.title || (m.content || '').slice(0, 30);
  const excerpt = (m.content || '').replace(/\s+/g, ' ').slice(0, 80);
  const tags = m.tags && m.tags.length > 0 ? ` (${m.tags.map((t) => `#${t}`).join(' ')})` : '';
  return `[${index}] ${formatDate(m.createdAt)} | ${title} | ${excerpt}${tags} (id: ${m.name})`;
};

async function handleMemoryCommand(email: string | undefined, action: string, args: string[]): Promise<string> {
  if (!email) {
    return 'Memory is unavailable: the run has no user context (userEmail missing).';
  }
  if (action === 'store') {
    const { positional, tags } = parseFlags(args);
    if (positional.length === 0) return 'Memory content is empty. Usage: memory store "<title>" <content> [--tags t1,t2]';
    let title: string;
    let content: string;
    if (positional.length === 1) {
      content = positional[0];
      title = content.slice(0, 30);
    } else {
      title = positional[0];
      content = positional.slice(1).join(' ');
    }
    if (!content.trim()) return 'Memory content is empty. Usage: memory store "<title>" <content> [--tags t1,t2]';
    try {
      await writeUserMemory(email, {
        name: genMemoryName(title),
        title,
        content,
        ...(tags && tags.length > 0 ? { tags } : {}),
        createdAt: new Date().toISOString(),
      });
    } catch (e) {
      console.error('siege memory store: failed', e);
      return `Failed to store memory note "${title}". Please try again.`;
    }
    return `Memory note stored: "${title}"${tags && tags.length ? ` (tags: ${tags.join(', ')})` : ''}. Use \`siege "memory list"\` to review.`;
  }

  if (action === 'search') {
    const { positional, tags, limit } = parseFlags(args);
    const query = positional.join(' ').toLowerCase();
    const all = await listUserMemories(email);
    let results = sortByDateDesc(all.filter((m) => m.name !== PROFILE_KEY));
    if (tags && tags.length > 0) {
      results = results.filter((m) => (m.tags || []).some((t) => tags.includes(t)));
    }
    if (query) {
      results = results.filter((m) => {
        const title = (m.title || '').toLowerCase();
        const content = (m.content || '').toLowerCase();
        const tagStr = (m.tags || []).join(' ').toLowerCase();
        return title.includes(query) || content.includes(query) || tagStr.includes(query);
      });
    }
    const max = limit || 5;
    if (results.length === 0) return 'No relevant memories found.';
    const listText = results.slice(0, max).map((m, i) => formatLine(i + 1, m)).join('\n');
    return `Search results (showing top ${Math.min(max, results.length)} of ${results.length}):\n${listText}\n\nTo read the full content of a note, use: \`siege "memory read <id>"\`.`;
  }

  if (action === 'list') {
    const { positional, limit } = parseFlags(args);
    const page = parseInt(positional[0], 10) || 1;
    const perPage = limit || parseInt(positional[1], 10) || 5;
    if (page < 1 || perPage < 1) return 'Invalid page or limit. They must be positive integers.';
    const all = await listUserMemories(email);
    const dynamic = sortByDateDesc(all.filter((m) => m.name !== PROFILE_KEY));
    const total = dynamic.length;
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    if (page > totalPages) return `Page ${page} is out of range. Total pages: ${totalPages}.`;
    const start = (page - 1) * perPage;
    const pageItems = dynamic.slice(start, start + perPage);
    if (pageItems.length === 0) return 'No memory notes yet. Store one with: siege "memory store \\"<title>\\" <content>"';
    const listText = pageItems.map((m, i) => formatLine(start + i + 1, m)).join('\n');
    return `Memory Notes (Page ${page}/${totalPages}, Total: ${total}):\n${listText}\n\nTo read a note: \`siege "memory read <id>"\`. To delete: \`siege "memory delete <id>"\`.`;
  }

  if (action === 'read') {
    const id = args[0];
    if (!id) return 'Please specify a memory id to read.';
    const memory = await readUserMemory(email, id);
    if (!memory) return `Memory '${id}' not found. Use \`siege "memory list"\` to see available notes.`;
    const title = memory.title || (memory.content || '').slice(0, 30);
    const tags = memory.tags && memory.tags.length > 0 ? `\nTags: ${memory.tags.join(', ')}` : '';
    return `Memory Note: ${title}\nID: ${memory.name}\nCreated: ${formatDate(memory.createdAt)}${tags}\n\n${memory.content}`;
  }

  if (action === 'update') {
    const { positional, tags } = parseFlags(args);
    const id = positional[0];
    if (!id) return 'Please specify a memory id to update.';
    const existing = await readUserMemory(email, id);
    if (!existing) return `Memory '${id}' not found.`;
    if (positional.length === 1) return 'Nothing to update. Usage: memory update <id> "<new_title>" <new_content>';
    const title = positional[1];
    const content = positional.slice(2).join(' ');
    if (!content.trim()) return 'New content is empty. Usage: memory update <id> "<new_title>" <new_content>';
    try {
      // Updating a legacy file-backed note writes it into the DB (per-user);
      // from then on the DB record supersedes the shared file in listings.
      await writeUserMemory(email, {
        name: existing.name,
        title,
        content,
        ...(tags && tags.length > 0 ? { tags } : (existing.tags ? { tags: existing.tags } : {})),
        createdAt: existing.createdAt,
      });
    } catch (e) {
      console.error('siege memory update: failed', e);
      return `Failed to update memory note "${title}". Please try again.`;
    }
    return `Memory note updated: "${title}".`;
  }

  if (action === 'delete') {
    const idOrIndex = args[0];
    if (!idOrIndex) return 'Please specify a memory id or index to delete.';
    const all = await listUserMemories(email);
    const dynamic = sortByDateDesc(all.filter((m) => m.name !== PROFILE_KEY));
    const index = parseInt(idOrIndex, 10);
    let targetName = '';
    if (!isNaN(index)) {
      if (index < 1 || index > dynamic.length) {
        return `Invalid index: ${idOrIndex}. Total active memories: ${dynamic.length}.`;
      }
      targetName = dynamic[index - 1].name;
    } else {
      const found = dynamic.find((m) => m.name === idOrIndex);
      if (!found) return `Memory id '${idOrIndex}' not found.`;
      targetName = found.name;
    }
    try {
      const deleted = await deleteUserMemory(email, targetName);
      if (!deleted) return `Memory '${targetName}' not found.`;
    } catch (e) {
      console.error('siege memory delete: failed', e);
      return `Failed to delete memory '${targetName}'. Please try again.`;
    }
    return `Memory '${targetName}' successfully deleted.`;
  }

  return `Unknown memory action: ${action}. Available: store, search, list, read, update, delete.`;
}

// ── skill command ──
// Skills live pre-installed in ~/.Sally/skills. The loop injects a catalog
// (name + description) into the system prompt; execution = read SKILL.md via
// file_read, run scripts via shell. `install` only fetches from SkillHub.

async function handleSkillCommand(action: string, args: string[]): Promise<string> {
  if (action === 'list') {
    const local = await listDirSkills();
    if (local.length === 0) return `No skills in ${SKILLS_DIR}. Use \`siege "skill search <query>"\` to find skills on SkillHub.`;
    return 'Available skills (also listed in your system prompt catalog):\n' + local.map((s) =>
      `- ${s.name}: ${s.description}\n  instructions: ${SKILLS_DIR}/${s.name}/SKILL.md`
    ).join('\n');
  }

  if (action === 'search') {
    const query = args.join(' ').toLowerCase();
    const local = await listDirSkills();
    const results = local.filter((s) =>
      s.name.toLowerCase().includes(query) ||
      s.description.toLowerCase().includes(query) ||
      s.displayName.toLowerCase().includes(query));
    if (results.length > 0) {
      return 'Matching local skills:\n' + results.map((s) => `- ${s.name}: ${s.description}`).join('\n');
    }
    // Fallback to SkillHub remote search
    try {
      const data = await searchSkillhub(query);
      const remoteResults = data?.results ?? [];
      if (remoteResults.length === 0) return 'No skills found matching your query.';
      return 'Available skills from SkillHub:\n' + remoteResults.map((s) => `- ${s.slug}: ${s.name} - ${s.description}`).join('\n') +
        '\n\nInstall with `siege "skill install <slug>"` to download into the local skills directory.';
    } catch {
      return 'No skills found matching your query.';
    }
  }

  if (action === 'install') {
    const name = args[0];
    if (!name) return 'Please specify a skill name to install.';
    ensureSkillsDir();
    const existing = await findDirSkill(name);
    if (existing) {
      return `Skill "${name}" is already installed locally. Read ${SKILLS_DIR}/${name}/SKILL.md when you need it.`;
    }
    // Not local: download from SkillHub into ~/.Sally/skills. The skill then
    // becomes part of the catalog (the prompt catalog refreshes next run).
    try {
      await installSkillhubSkill(name);
    } catch (err: any) {
      return `Skill "${name}" not found in local skills or SkillHub. ${err?.message || ''}`;
    }
    const skill = await findDirSkill(name);
    if (!skill) {
      return `Skill "${name}" was downloaded from SkillHub, but no SKILL.md was found after extraction. Check ${SKILLS_DIR}/${name}/ manually.`;
    }
    return `Skill "${name}" downloaded from SkillHub into ${SKILLS_DIR}/${name}/.\n` +
      `It will appear in your skill catalog on the next run. To use it right now, read ${SKILLS_DIR}/${name}/SKILL.md with file_read and follow its instructions.`;
  }

  if (action === 'delete') {
    const name = args[0];
    if (!name) return 'Please provide the skill name to delete.';
    try {
      const deleted = await deleteDirSkill(name);
      if (!deleted) return `Skill "${name}" not found.`;
    } catch (err: any) {
      return `Skill "${name}" delete failed: ${err?.message ?? err}`;
    }
    return `Skill "${name}" has been deleted permanently from ${SKILLS_DIR}.`;
  }

  return `Unknown skill action: ${action}. Available: list, search, install, delete.`;
}

// ── tool command (registry-backed install/uninstall) ──

async function handleToolCommand(
  sessionId: string,
  pool: string[] | undefined,
  action: string,
  args: string[],
): Promise<string> {
  const { listCatalog } = await import('../registry');
  const catalog = listCatalog(pool).filter((t) => t.name !== 'siege');
  const state = getDynamicState(sessionId);

  if (action === 'list') {
    const dynamic = new Set(state.dynamicTools);
    const installed = catalog.filter((t) => DEFAULT_TOOLS.includes(t.name) || dynamic.has(t.name));
    const available = catalog.filter((t) => !DEFAULT_TOOLS.includes(t.name) && !dynamic.has(t.name));
    const lines: string[] = [];
    lines.push(`Installed tools (${installed.length}):`);
    lines.push(...(installed.length > 0
      ? installed.map((t) => `- ${t.name}: ${t.description}`)
      : ['- (none)']));
    if (available.length > 0) {
      lines.push('');
      lines.push(`Available to install (${available.length}, use \`siege "tool install <name>"\`):`);
      lines.push(...available.map((t) => `- ${t.name}: ${t.description}`));
    }
    return lines.join('\n');
  }

  if (action === 'search') {
    const query = args.join(' ').toLowerCase();
    const results = catalog.filter((t) =>
      t.name.toLowerCase().includes(query) ||
      t.description.toLowerCase().includes(query));
    if (results.length === 0) return 'No tools found matching your query.';
    return 'Available tools:\n' + results.map((t) => `- ${t.name}: ${t.description}`).join('\n');
  }

  if (action === 'install') {
    const name = args[0];
    if (!name) return 'Please specify a tool name to install.';
    if (!catalog.some((t) => t.name === name)) {
      return `Tool "${name}" not found. Use \`siege "tool search <query>"\` to list available tools.`;
    }
    const { installed, evicted } = installDynamicTool(sessionId, name);
    if (!installed) return `Tool "${name}" is already installed.`;
    return evicted
      ? `Tool "${name}" installed successfully. Auto-uninstalled least recently used tool "${evicted}". You can now call it directly.`
      : `Tool "${name}" installed successfully. You can now call it directly.`;
  }

  if (action === 'uninstall') {
    const name = args[0];
    if (!name) return 'Please specify a tool name to uninstall.';
    const removed = uninstallDynamicTool(sessionId, name);
    if (!removed) return `Tool "${name}" is not installed.`;
    return `Tool "${name}" uninstalled successfully.`;
  }

  return `Unknown tool action: ${action}. Available: list, search, install, uninstall.`;
}

// ── registration ──

registerTool({
  definition: {
    name: 'siege',
    description: `Execute management commands for tools, skills, and memory.
Syntax:
- tool <list|search|install|uninstall> [query|name]
- skill <list|search|install|delete> [query|name]
  (skills are pre-installed in ${SKILLS_DIR}; "install" only downloads a missing skill from SkillHub)
- memory <store|search|list|read|update|delete> ["<title>" <content> | <query> | <id> ...] [--tags t1,t2] [--limit n]
- help [command]`,
    parameters: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'The management command to execute.' },
      },
      required: ['command'],
    },
  },
  mode: 'server',
  execute: async (args, _signal, _ui, ctx) => {
    const command = String(args.command ?? '');
    const parsed = parseCommand(command);
    const sessionId = ctx?.sessionId ?? 'sally-default';

    switch (parsed.type) {
      case 'tool':
        return await handleToolCommand(sessionId, ctx?.toolPool, parsed.action, parsed.args);
      case 'skill':
        return await handleSkillCommand(parsed.action, parsed.args);
      case 'memory':
        return await handleMemoryCommand(ctx?.userEmail, parsed.action, parsed.args);
      case 'task':
        return 'Task management is not available in this environment yet. Track progress in your replies.';
      case 'session':
        return 'Session history search is not available in this environment yet.';
      case 'help':
        return `Siege Help:
Use this tool to manage your environment.
Commands:
- tool: Manage business tools (list, search, install, uninstall)
  tool list                      show installed and available tools
  tool search <query>            find tools by name/description
  tool install <name>            install a tool into this session
  tool uninstall <name>          remove an installed tool
- skill: Discover and manage skills pre-installed in ${SKILLS_DIR} (list, search, install, delete)
  skill list                     show local skills with their SKILL.md paths
  skill search <query>           local skills first, then SkillHub
  skill install <name>           download a missing skill from SkillHub into the local directory
  skill delete <name>            permanently delete a local skill
- memory: Persistent note storage (store, search, list, read, update, delete)
  Each note has a readable title, date, optional tags and an auto-generated id.
  memory store "<title>" <content> [--tags t1,t2]
  memory search <query> [--tags t1,t2] [--limit n]
  memory list [page] [limit]
  memory read <id> | memory update <id> "<new_title>" <new_content> | memory delete <id>
- help [command]`;
      default:
        return `Unknown command type: ${parsed.type}. Try "help".`;
    }
  },
});

/** Exposed for the loop: mark an installed dynamic tool as used (LRU). */
export function markToolUsed(sessionId: string, name: string) {
  touchDynamicTool(sessionId, name);
}
