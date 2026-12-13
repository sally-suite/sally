/**
 * index.ts — Wiki Knowledge Base Tool
 *
 * Seven CLI-style sub-commands (like siege):
 *   wiki ingest <path1 path2 ...>   — ingest files or directories
 *   wiki search <query>             — BM25 search
 *   wiki list                       — list wiki structure
 *   wiki read <pagePath>            — read a page
 *   wiki related <path> [depth]     — traverse [[links]] graph
 *   wiki note <path> <content>      — append a research note
 *   wiki help                       — show help
 *
 * Agents that need Wiki should include "wiki" in their tools array.
 */

import { ChatState, ITool } from 'chat-list/types/plugin';
import { snakeToWords, buildChatMessage } from 'chat-list/utils';
import api from '@api/index';
import { getProjectFileService } from 'chat-list/service/file';
import { wikiIngestWithProgress, JobState } from 'chat-list/service/wiki';
import { buildProjectSourceRef } from 'chat-list/service/backend-scope';
import { parseWikiCommand, WikiAction } from './parser';
import { isProjectWikiActive } from 'chat-list/project-sources/wiki-enabled';

// ──────────────────────────────────────────────────────────────────────────────
//  Handlers
// ──────────────────────────────────────────────────────────────────────────────

/** Resolve projectId from context. */
function getProjectId(context: ChatState): number | null {
    const { currentProject } = context;
    if (typeof currentProject?.id == 'undefined' || currentProject?.id == null) {
        return null;
    }
    return context.currentProject?.id || 0;
}

// ── ingest ──────────────────────────────────────────────────────────────────

async function handleIngest(args: string[], context: ChatState): Promise<string> {
    const { appendMsg, updateMsg } = context;
    const projectId = getProjectId(context);
    if (typeof projectId == 'undefined' || projectId == null) {
        return 'No project selected. Please select a project first.';
    }

    if (args.length === 0) {
        return 'Usage: wiki ingest <path1 path2 ...>  — ingest files or directories into the wiki\n' +
            'Example: wiki ingest /src/services/auth /docs/api.md';
    }

    const fs = getProjectFileService();
    if (!fs) {
        return 'No file service available.';
    }
    const { model, provider } = context;
    console.log(model, provider);
    // Expand paths: directories are listed recursively
    const allFiles: string[] = [];
    for (const rawPath of args) {
        // Ensure path starts with /
        const filePath = rawPath.startsWith('/') ? rawPath : '/' + rawPath;
        const meta = await fs.stat(filePath);
        if (!meta) {
            return `Path not found: ${filePath}`;
        }
        if (meta.isDirectory) {
            const entries = await fs.readDir(filePath, { recursive: true });
            const files = entries
                .filter(e => !e.isDirectory)
                .map(e => e.path);
            allFiles.push(...files);
        } else {
            allFiles.push(filePath);
        }
    }

    if (allFiles.length === 0) {
        return 'No files found in the specified paths.';
    }

    // Chat message updated while polling ingest job state
    let msg: any = null;

    function buildProgressLine(state: JobState): string {
        const emoji: Record<string, string> = {
            pending: '⏳',
            running: '🧠',
            completed: '✅',
            failed: '❌',
            cancelled: '🛑',
        };
        const statusEmoji = emoji[state.status] || '•';
        let line = `${statusEmoji} `;
        if (state.progressNum) {
            line += `[${state.progressNum}] `;
        }
        line += state.progress || '';

        // Append created/updated page info when completed
        if (state.status === 'completed' && (state.newPages?.length || state.updatedPages?.length)) {
            const parts: string[] = [];
            if (state.newPages?.length) parts.push(`Created: ${state.newPages.join(', ')}`);
            if (state.updatedPages?.length) parts.push(`Updated: ${state.updatedPages.join(', ')}`);
            line += ` (${parts.join('; ')})`;
        }

        if (state.status === 'failed' && state.error) {
            line += ` — ${state.error}`;
        }

        return line;
    }

    let lastProgressLine = '';

    function renderProgress(line: string) {
        const text = '📥 Wiki Ingest Progress\n\n' + line;
        if (!msg) {
            msg = buildChatMessage('```\n' + text + '\n```', 'text');
            appendMsg(msg);
        } else {
            msg.content = '```\n' + text + '\n```';
            updateMsg((msg as any)._id, msg);
        }
    }

    try {
        const finalState = await wikiIngestWithProgress(
            projectId,
            allFiles,
            (state) => {
                // Overwrite progress line on each poll
                lastProgressLine = buildProgressLine(state);
                renderProgress(lastProgressLine);
            },
            provider,
            model,
            buildProjectSourceRef(context.currentProject),
        );

        if (finalState.status === 'cancelled') {
            return 'Ingest cancelled.';
        }
        if (finalState.status === 'failed') {
            const errorText = `📥 Wiki Ingest Failed\n\nError: ${finalState.error || 'unknown'}`;
            if (msg) {
                msg.content = '```\n' + errorText + '\n```';
                updateMsg((msg as any)._id, msg);
            }
            return `Ingest failed: ${finalState.error || 'unknown'}`;
        }

        return `Ingest completed. Processed ${allFiles.length} file(s).` +
            (finalState.newPages?.length || finalState.updatedPages?.length
                ? `\nCreated: ${finalState.newPages?.length || 0}, Updated: ${finalState.updatedPages?.length || 0}`
                : '');
    } catch (err: any) {
        const errorText = `📥 Wiki Ingest Failed\n\nError: ${err.message}`;
        if (msg) {
            msg.content = '```\n' + errorText + '\n```';
            updateMsg((msg as any)._id, msg);
        }
        return `Ingest failed: ${err.message}`;
    }
}

// ── search (server-side BM25) ───────────────────────────────────────────────

async function handleSearch(args: string[], context: ChatState): Promise<string> {
    const projectId = getProjectId(context);
    if (typeof projectId == 'undefined' || projectId == null) {
        return 'No project selected.';
    }

    const query = args.join(' ');
    if (!query) {
        return 'Usage: wiki search <query>  — search the wiki\nExample: wiki search authentication flow';
    }

    let resp: any;
    try {
        resp = await api.wikiSearch({ projectId, query, topK: 6 });
    } catch (err: any) {
        return `Search failed: ${err.message}`;
    }

    const results = resp?.results;
    if (!results || results.length === 0) {
        return `No results found for "${query}". Try different keywords or use \`wiki ingest\` to add knowledge first.`;
    }

    const output: string[] = [
        `## Search Results: "${query}"`,
        `Found ${results.length} matching page(s):\n`,
    ];

    for (let i = 0; i < results.length; i++) {
        const r = results[i];
        output.push(`### ${i + 1}. ${r.title}`);
        output.push(`**Path**: \`${r.path}\``);
        output.push(`**Relevance**: ${r.relevance}`);
        output.push(`**Confidence**: ${r.confidence}`);
        if (r.matched_terms && r.matched_terms.length > 0) {
            output.push(`**Matched Terms**: ${r.matched_terms.join(', ')}`);
        }
        if (r.excerpt) {
            output.push(`\n${r.excerpt}\n`);
        }
    }

    output.push('---\nTo read a specific page in full, use: `wiki read "<pagePath>"`');
    output.push('To find related pages, use: `wiki related <pagePath> [depth]`');

    return output.join('\n');
}

// ── list ────────────────────────────────────────────────────────────────────

async function handleList(context: ChatState): Promise<string> {
    const projectId = getProjectId(context);
    if (typeof projectId == 'undefined' || projectId == null) {
        return 'No project selected.';
    }

    let data: any;
    try {
        data = await api.wikiList({ projectId });
    } catch (err: any) {
        return `Failed to list wiki: ${err.message}`;
    }

    if (!data || !data.stats) {
        return 'Wiki not initialized. Please ingest files first.';
    }

    const lines: string[] = [];
    lines.push(`## Wiki Knowledge Base`);
    lines.push(`Total pages: ${data.stats.totalPages}`);
    lines.push(`Last update: ${data.stats.lastUpdate}`);
    lines.push(`Pending files: ${data.stats.pendingFiles}\n`);

    const formatSection = (title: string, entries: Array<{ path: string; title: string }>) => {
        if (!entries || entries.length === 0) return;
        lines.push(`### ${title} (${entries.length})`);
        for (const entry of entries) {
            lines.push(`- **${entry.title}** — \`${entry.path}\``);
        }
        lines.push('');
    };

    formatSection('Entities', data.entities);
    formatSection('Concepts', data.concepts);
    formatSection('Synthesis', data.synthesis);

    lines.push('---\nCommands:');
    lines.push('- `wiki read "<pagePath>"`       — Read a page');
    lines.push('- `wiki search <query>`          — Search knowledge (BM25)');
    lines.push('- `wiki related <path> [depth]`  — Find related pages via [[links]]');
    lines.push('- `wiki note <path> <content>`   — Append research note to a page');
    lines.push('- `wiki ingest <path>`           — Ingest files/directories');

    return lines.join('\n');
}

// ── read ────────────────────────────────────────────────────────────────────

async function handleRead(args: string[], context: ChatState): Promise<string> {
    const projectId = getProjectId(context);
    if (typeof projectId == 'undefined' || projectId == null) {
        return 'No project selected.';
    }

    const pagePath = args.join(' ');
    if (!pagePath) {
        return 'Usage: wiki read <pagePath>\n' +
            'Example: wiki read entities/AuthService.md\n' +
            'Use `wiki list` to see available pages.';
    }

    let data: any;
    try {
        data = await api.wikiRead({ projectId, pagePath });
    } catch (err: any) {
        return `Failed to read page: ${err.message}\n\nUse \`wiki list\` to see available pages.`;
    }

    if (!data || !data.content) {
        return `Page not found: ${pagePath}`;
    }

    // Cap response length
    const content = data.content as string;
    const MAX_CHARS = 8000;
    if (content.length > MAX_CHARS) {
        return content.slice(0, MAX_CHARS) +
            `\n\n---\n> ⚠️ Content truncated (${content.length} chars). Use wiki search for targeted queries.`;
    }

    return content;
}

// ── related ─────────────────────────────────────────────────────────────────

async function handleRelated(args: string[], context: ChatState): Promise<string> {
    const projectId = getProjectId(context);
    if (typeof projectId == 'undefined' || projectId == null) {
        return 'No project selected.';
    }

    if (args.length === 0) {
        return 'Usage: wiki related <pagePath> [depth]\n' +
            'Example: wiki related entities/AuthService.md 1\n' +
            'depth: 1=direct links only (default), 2=links of links';
    }

    const pagePath = args[0];
    const depth = args.length > 1 ? parseInt(args[1], 10) : 1;

    let resp: any;
    try {
        resp = await api.wikiRelated({ projectId, pagePath, depth });
    } catch (err: any) {
        return `Failed to get related pages: ${err.message}`;
    }

    const result = resp;
    if (!result || !result.pages || result.pages.length === 0) {
        return `No related pages found for: ${pagePath}`;
    }

    const output: string[] = [
        `## Related Pages for: ${pagePath}`,
        `Traversal depth: ${result.depth} | Total: ${result.total}\n`,
    ];

    for (const p of result.pages) {
        const indent = '  '.repeat(p.depth);
        output.push(`${indent}- **${p.title}** (depth ${p.depth}) — \`${p.path}\``);
        if (p.excerpt) {
            output.push(`${indent}  ${p.excerpt}`);
        }
        output.push('');
    }

    output.push('---\nTo read any page in full, use: `wiki read "<pagePath>"`');

    return output.join('\n');
}

// ── note ────────────────────────────────────────────────────────────────────

async function handleNote(args: string[], context: ChatState): Promise<string> {
    const projectId = getProjectId(context);
    if (typeof projectId == 'undefined' || projectId == null) {
        return 'No project selected.';
    }

    if (args.length < 2) {
        return 'Usage: wiki note <pagePath> <content>\n' +
            'Example: wiki note entities/AuthService.md "Found that OAuth2.0 was deprecated in v3"';
    }

    const pagePath = args[0];
    const note = args.slice(1).join(' ');

    let resp: any;
    try {
        resp = await api.wikiAddNote({ projectId, pagePath, note });
    } catch (err: any) {
        return `Failed to add note: ${err.message}\n\nMake sure the page exists (use \`wiki list\` to check).`;
    }

    if (resp?.success) {
        return `✅ Note appended to ${pagePath} (${resp.appended_chars} chars added).`;
    }

    return `Failed to add note to ${pagePath}.`;
}

// ── help ────────────────────────────────────────────────────────────────────

function handleHelp(): string {
    return `## Wiki Knowledge Base Tool

Manage and query the project's structured knowledge base (wiki/).

### Commands:

**wiki ingest <path1 path2 ...>**
  Ingest files or directories into the knowledge base.
  Directories are recursively scanned for all supported files.
  Example: \`wiki ingest /src/services/auth /docs/api.md\`

**wiki search <query>**
  Search across all wiki pages using BM25 ranking.
  Returns relevance-sorted results with snippets.
  Example: \`wiki search authentication flow\`

**wiki list**
  List all pages in the knowledge base (entities, concepts, synthesis).
  Shows total pages, last update time, and pending files.

**wiki read <pagePath>**
  Read the full content of a specific wiki page.
  Example: \`wiki read entities/AuthService.md\`

**wiki related <pagePath> [depth]**
  Discover related pages via [[wiki link]] graph traversal.
  depth=1 (default): direct links; depth=2: links of links.
  Example: \`wiki related entities/AuthService.md 1\`

**wiki note <pagePath> <content>**
  Append a research note to a wiki page (append-only, safe).
  The note is dated and marked as Agent-generated.
  Example: \`wiki note entities/AuthService.md "OAuth2.0 was deprecated in v3"\`

**wiki help**
  Show this help message.`;
}

// ── Dispatch ────────────────────────────────────────────────────────────────

async function handleWikiCommand(
    action: WikiAction,
    args: string[],
    context: ChatState,
): Promise<string> {
    const projectId = getProjectId(context);
    const project = context.currentProject;
    if (!isProjectWikiActive(project)) {
        return 'Wiki is disabled for this project. Add a Wiki source in the project sidebar.';
    }
    switch (action) {
        case 'ingest':
            return handleIngest(args, context);
        case 'search':
            return handleSearch(args, context);
        case 'list':
            return handleList(context);
        case 'read':
            return handleRead(args, context);
        case 'related':
            return handleRelated(args, context);
        case 'note':
            return handleNote(args, context);
        case 'help':
        default:
            return handleHelp();
    }
}

// ──────────────────────────────────────────────────────────────────────────────
//  ITool definition
// ──────────────────────────────────────────────────────────────────────────────

const wikiTool: ITool = {
    name: 'wiki',
    displayName: 'Wiki Knowledge Base',
    description: `Manage and query the project's structured knowledge base (wiki/).
Supports 7 sub-commands (use wiki help for details):
- wiki ingest <path1 path2 ...>   — Ingest files/directories
- wiki search <query>             — BM25 search
- wiki list                       — List all pages
- wiki read <pagePath>            — Read a page
- wiki related <path> [depth]     — Find related pages via [[links]]
- wiki note <path> <content>      — Append research note
- wiki help                       — Show help

To use: wiki <sub-command> [args...]`,
    parameters: {
        type: 'object',
        properties: {
            command: {
                type: 'string',
                description: `The wiki command to execute. Format: wiki <action> [args...]
Actions:
- ingest:  Ingest files or directories (multiple paths; directories recurse)
- search:  BM25 search with natural-language queries
- list:    List all wiki pages
- read:    Read a page (requires pagePath)
- related: Related pages via [[link]] graph; optional depth
- note:    Append a research note (append-only)
- help:    Show help`,
            },
        },
        required: ['command'],
    },
    formatDisplayName: (args: any) => {
        try {
            const parsed = parseWikiCommand(args.command);
            const actionWord = snakeToWords(parsed.action);
            if (parsed.action === 'search') {
                return `Wiki Search: ${parsed.args.join(' ')}`;
            }
            if (parsed.action === 'ingest') {
                const targets = parsed.args.map(p => p.split('/').pop()).join(', ');
                return targets ? `Wiki Ingest: ${targets}` : 'Wiki Ingest';
            }
            if (parsed.action === 'read') {
                const pageName = parsed.args.join(' ').split('/').pop() || '';
                return pageName ? `Wiki Read: ${pageName}` : 'Wiki Read';
            }
            if (parsed.action === 'related') {
                const pathName = parsed.args[0]?.split('/').pop() || '';
                return pathName ? `Wiki Related: ${pathName}` : 'Wiki Related';
            }
            if (parsed.action === 'note') {
                const pathName = parsed.args[0]?.split('/').pop() || '';
                return pathName ? `Wiki Note: ${pathName}` : 'Wiki Note';
            }
            return `Wiki: ${actionWord}`;
        } catch {
            return snakeToWords(args.command);
        }
    },
    func: async ({ command, context }: any) => {
        const parsed = parseWikiCommand(command);
        return handleWikiCommand(parsed.action, parsed.args, context);
    },
};

export default wikiTool;
export { wikiTool };