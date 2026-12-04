import { ChatState } from 'chat-list/types/plugin';
import {
    getSessionsPaginated,
    getAllSessions,
    getSession,
} from 'chat-list/service/session';
import { Session } from 'chat-list/service/db';

// ── arg parsing ────────────────────────────────────────────────────────────────

interface SessionArgs {
    id: string;
    flags: Record<string, string | boolean>;
}

function parseSessionArgs(args: string[], action = ''): SessionArgs {
    const flags: Record<string, string | boolean> = {};
    let id = '';

    // Resolve action from the first arg if it's a known action keyword
    const knownActions = ['map'];
    let resolvedAction = action;
    if (!resolvedAction && args.length > 0 && knownActions.includes(args[0])) {
        resolvedAction = args[0];
        args = args.slice(1);
    }

    if (resolvedAction === 'map') {
        flags.map = true;
    }

    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        if (arg === '--map') {
            flags.map = true;
        } else if (arg === '--keywords') {
            flags.keywords = args[++i] || '';
        } else if (arg === '--limit') {
            flags.limit = args[++i] || '';
        } else if (arg === '--summary') {
            flags.summary = true;
        } else if (arg === '--messages') {
            flags.messages = true;
        } else if (!arg.startsWith('-') && !id) {
            id = arg;
        }
    }

    return { id, flags };
}

// ── helpers ────────────────────────────────────────────────────────────────────

const MAX_SESSION_PREVIEW = 120;
const MAX_MAP_SESSIONS = 50;

function previewText(text: string, maxLen = MAX_SESSION_PREVIEW): string {
    const cleaned = text.replace(/\n/g, ' ').trim();
    if (cleaned.length <= maxLen) return cleaned;
    return cleaned.slice(0, maxLen) + '…';
}

function sessionMatchesKeywords(session: Session, keywords: string[]): boolean {
    const searchable = [
        session.input,
        ...session.messages.map((m) => (typeof m.content === 'string' ? m.content : '')),
    ].join(' ').toLowerCase();

    return keywords.every((kw) => searchable.includes(kw.toLowerCase()));
}

function formatSessionCard(session: Session, index: number): string {
    const msgCount = session.messages.length;
    const date = new Date(session.createdAt).toLocaleDateString();
    const input = previewText(session.input || '(no input)', 80);
    const shortId = session.id.length > 8 ? session.id.slice(0, 8) : session.id;
    const taskInfo = session.tasks?.length ? ` | tasks:${session.tasks.length}` : '';

    return [
        `**${index}. ${shortId}** — ${session.agent} / ${session.model}`,
        `   ${date} | msgs:${msgCount}${taskInfo}`,
        `   "${input}"`,
        `   id: \`${session.id}\``,
    ].join('\n');
}

function formatSessionDetail(session: Session, flags: Record<string, string | boolean>): string {
    const lines: string[] = [];
    const date = new Date(session.createdAt).toLocaleString();

    lines.push(`## Session: ${session.id}`);
    lines.push('');
    lines.push('### Metadata');
    lines.push(`- Agent: ${session.agent}`);
    lines.push(`- Model: ${session.model}`);
    lines.push(`- Created: ${date}`);
    lines.push(`- Messages: ${session.messages.length}`);
    if (session.tasks?.length) {
        lines.push(`- Tasks: ${session.tasks.length}`);
        for (const t of session.tasks) {
            const status = t.status || '?';
            const summary = typeof t === 'string' ? t : (t.summary || t.title || '(no summary)');
            lines.push(`  - [${status}] ${summary}`);
        }
    }
    if (session.memory?.length) {
        lines.push(`- Memory entries: ${session.memory.length}`);
    }
    lines.push('');

    // Messages
    const showSummary = flags.summary;
    const showMessages = flags.messages;

    if (showSummary) {
        // Summary mode: first 3 + last 2 messages
        const msgs = session.messages;
        lines.push('### Messages (summary)');
        lines.push(`Showing first ${Math.min(3, msgs.length)} and last ${Math.min(2, Math.max(0, msgs.length - 3))} of ${msgs.length} messages:`);
        lines.push('');

        for (let i = 0; i < Math.min(3, msgs.length); i++) {
            const role = msgs[i].role || 'unknown';
            const content = typeof msgs[i].content === 'string' ? msgs[i].content : JSON.stringify(msgs[i].content);
            lines.push(`**[${i + 1}] ${role}:** ${previewText(content, 200)}`);
            lines.push('');
        }

        if (msgs.length > 5) {
            lines.push(`... ${msgs.length - 5} messages omitted ...`);
            lines.push('');
        }

        for (let i = Math.max(3, msgs.length - 2); i < msgs.length; i++) {
            const role = msgs[i].role || 'unknown';
            const content = typeof msgs[i].content === 'string' ? msgs[i].content : JSON.stringify(msgs[i].content);
            lines.push(`**[${i + 1}] ${role}:** ${previewText(content, 200)}`);
            lines.push('');
        }
    } else if (showMessages) {
        // Full messages mode
        lines.push('### Messages');
        lines.push('');
        for (let i = 0; i < session.messages.length; i++) {
            const msg = session.messages[i];
            const role = msg.role || 'unknown';
            const content = typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content);
            lines.push(`**[${i + 1}] ${role}:**`);
            lines.push(content);
            lines.push('');
        }
    } else {
        // Default: show input + first assistant response truncated
        const userMsg = session.messages.find((m) => m.role === 'user');
        const assistantMsg = session.messages.find((m) => m.role === 'assistant');

        lines.push('### Input');
        if (userMsg) {
            const content = typeof userMsg.content === 'string' ? userMsg.content : JSON.stringify(userMsg.content);
            lines.push(previewText(content, 500));
        } else {
            lines.push(session.input || '(no input)');
        }

        if (assistantMsg) {
            lines.push('');
            lines.push('### First Response');
            const content = typeof assistantMsg.content === 'string' ? assistantMsg.content : JSON.stringify(assistantMsg.content);
            lines.push(previewText(content, 500));
        }
    }

    lines.push('');
    lines.push('### Commands');
    lines.push(`  session ${session.id} --summary    View summary with truncated messages`);
    lines.push(`  session ${session.id} --messages   View all messages in full`);

    return lines.join('\n');
}

// ── display name ───────────────────────────────────────────────────────────────

import { splitCommandArgs } from './parser';

export function formatSessionDisplayName(command: string): string {
    const parts = splitCommandArgs(command);
    const rest = parts.slice(1);
    if (rest.length === 0) return 'Session';

    const first = rest[0];

    if (first === '--map' || first === 'map') {
        const kwIdx = rest.indexOf('--keywords');
        const keywords = kwIdx !== -1 && rest[kwIdx + 1] ? rest[kwIdx + 1] : '';
        if (keywords) return `Session Map: "${keywords}"`;
        return 'Session Map';
    }

    const shortId = first.length > 8 ? first.slice(0, 8) : first;

    if (rest.includes('--messages')) return `Session: ${shortId} (full)`;
    if (rest.includes('--summary')) return `Session: ${shortId} (summary)`;
    return `Session: ${shortId}`;
}

// ── main handler ───────────────────────────────────────────────────────────────

export const handleSessionCommand = async (
    action: string,
    args: string[],
    context: ChatState
): Promise<string> => {
    const { id, flags } = parseSessionArgs(args, action);
    const projectId = context.currentProject?.id;

    // ── --map ──────────────────────────────────────────────────────────────
    if (flags.map) {
        const keywords = flags.keywords
            ? (flags.keywords as string).split(',').map((k) => k.trim()).filter(Boolean)
            : [];

        const limit = flags.limit ? parseInt(flags.limit as string, 10) : MAX_MAP_SESSIONS;

        let sessions: Session[];

        if (keywords.length > 0) {
            // Search across input + messages content
            const all = await getAllSessions();
            sessions = (all || [])
                .filter((s) => !projectId || s.projectId === projectId)
                .filter((s) => sessionMatchesKeywords(s, keywords))
                .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                .slice(0, limit);
        } else {
            sessions = (await getSessionsPaginated(0, limit, projectId)) || [];
        }

        const lines: string[] = [];
        lines.push('## Session Map');
        if (projectId && context.currentProject) {
            lines.push(`Project: **${context.currentProject.name}**`);
        } else {
            lines.push('All projects');
        }
        if (keywords.length > 0) {
            lines.push(`Keywords: ${keywords.join(', ')}`);
        }
        lines.push('');

        if (sessions.length === 0) {
            lines.push(keywords.length > 0
                ? `No sessions matching: ${keywords.join(', ')}`
                : 'No sessions found.');
            return lines.join('\n');
        }

        lines.push(`Showing ${sessions.length} session${sessions.length === limit ? '+' : ''}:`);
        lines.push('');

        for (let i = 0; i < sessions.length; i++) {
            lines.push(formatSessionCard(sessions[i], i + 1));
            lines.push('');
        }

        lines.push('---');
        lines.push('### How to Read');
        lines.push('Use these commands to get session details on demand:');
        lines.push('  session <id>              Get session overview (input + first response)');
        lines.push('  session <id> --summary    View metadata + truncated message preview');
        lines.push('  session <id> --messages   View all messages in full');
        lines.push('  session --map --keywords <k1,k2>  Search sessions by content');

        return lines.join('\n');
    }

    // ── No id provided ────────────────────────────────────────────────────
    if (!id) {
        return `Usage:
  session --map                          List session summaries
  session --map --keywords <k1,k2>       Search sessions by content keywords
  session --map --limit <n>              Limit map results
  session <id>                           Get session overview
  session <id> --summary                 Metadata + truncated messages
  session <id> --messages                Full message history`;
    }

    // ── Get specific session ───────────────────────────────────────────────
    const session = await getSession(id);
    if (!session) {
        return `Session not found: \`${id}\`. Use **session --map** to list available sessions.`;
    }

    return formatSessionDetail(session, flags);
};
