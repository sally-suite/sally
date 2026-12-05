
import { saveUserMemory, getAllUserMemories, getUserMemory, deleteUserMemory } from 'chat-list/service/memory';
import { UserMemory } from 'chat-list/service/memory';

const PROFILE_KEY = 'user_personal_profile';

// ── helpers ─────────────────────────────────────────────────────

/** Build a filename-safe slug from a title (keeps letters/digits; spaces/illegal chars → underscore). */
const slugifyTitle = (title: string): string => {
    const slug = (title || '')
        .trim()
        .replace(/[\s/\\:*?"<>|.#]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 50);
    return slug;
};

/** Stable, date-sortable key: date prefix + readable title + random suffix (also used as desktop filename). */
export const genMemoryName = (title?: string): string => {
    const d = new Date();
    const pad = (n: number, l = 2) => String(n).padStart(l, '0');
    const date = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
    const rand = Math.random().toString(36).slice(2, 6);
    const slug = slugifyTitle(title) || 'note';
    return `${date}_${slug}_${rand}`;
};

/** Parse --tags and --limit flags; return remaining positional args. */
const parseFlags = (args: string[]): { positional: string[], tags?: string[], limit?: number } => {
    const positional: string[] = [];
    let tags: string[] | undefined;
    let limit: number | undefined;
    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--tags') {
            tags = (args[i + 1] || '').split(',').map(t => t.trim()).filter(Boolean);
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

const sortByDateDesc = (list: UserMemory[]): UserMemory[] =>
    [...list].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

const formatDate = (iso?: string): string => {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso.slice(0, 10);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** One human-readable line: date, title, excerpt, tags. */
const formatLine = (index: number, m: UserMemory): string => {
    const title = m.title || (m.content || '').slice(0, 30);
    const excerpt = (m.content || '').replace(/\s+/g, ' ').slice(0, 80);
    const tags = m.tags && m.tags.length > 0 ? ` (${m.tags.map(t => `#${t}`).join(' ')})` : '';
    return `[${index}] ${formatDate(m.createdAt)} | ${title} | ${excerpt}${tags} (id: ${m.name})`;
};

/**
 * Lightweight summary of recent memory notes (title, date, tags; no body) for the system prompt.
 * Full text via `memory_read` or `siege "memory read <id>"` when needed.
 */
export const buildMemorySummary = async (limit = 5): Promise<string> => {
    try {
        const allMemories = await getAllUserMemories();
        const recent = sortByDateDesc(allMemories.filter(m => m.name !== PROFILE_KEY)).slice(0, limit);
        if (recent.length === 0) return '';
        const lines = recent.map(m => {
            const title = m.title || (m.content || '').slice(0, 30);
            const tags = m.tags && m.tags.length > 0 ? ` (${m.tags.map(t => `#${t}`).join(' ')})` : '';
            return `- ${formatDate(m.createdAt)} | ${title}${tags}`;
        });
        return `## Memory Notes (recent ${recent.length}, summaries only)\n${lines.join('\n')}\nIf any note looks relevant to the current task, use \`siege "memory search <query>"\` to find the id, then \`siege "memory read <id>"\` to read its full content.`;
    } catch (e) {
        console.error('buildMemorySummary: failed', e);
        return '';
    }
};

// ── command handler ─────────────────────────────────────────────

export const handleMemoryCommand = async (action: string, args: string[]): Promise<string> => {
    if (action === 'store') {
        const { positional, tags } = parseFlags(args);
        if (positional.length === 0) return 'Memory content is empty. Usage: memory store "<title>" <content> [--tags t1,t2]';

        let title: string;
        let content: string;
        if (positional.length === 1) {
            // No title: use first 30 chars of content as title
            content = positional[0];
            title = content.slice(0, 30);
        } else {
            title = positional[0];
            content = positional.slice(1).join(' ');
        }
        if (!content.trim()) return 'Memory content is empty. Usage: memory store "<title>" <content> [--tags t1,t2]';

        const now = new Date().toISOString();
        try {
            await saveUserMemory({
                name: genMemoryName(title),
                title,
                content,
                tags: tags && tags.length > 0 ? tags : undefined,
                createdAt: now
            });
        } catch (e) {
            console.error('memory store: failed', e);
            return `Failed to store memory note "${title}". Please check the connection and try again.`;
        }
        return `Memory note stored: "${title}"${tags && tags.length ? ` (tags: ${tags.join(', ')})` : ''}. Use \`siege "memory list"\` to review.`;
    }

    if (action === 'search') {
        const { positional, tags, limit } = parseFlags(args);
        const query = positional.join(' ').toLowerCase();
        const allMemories = await getAllUserMemories();

        let results = sortByDateDesc(allMemories.filter(m => m.name !== PROFILE_KEY));
        if (tags && tags.length > 0) {
            results = results.filter(m => (m.tags || []).some(t => tags.includes(t)));
        }
        if (query) {
            results = results.filter(m => {
                const title = (m.title || '').toLowerCase();
                const content = (m.content || '').toLowerCase();
                const tagStr = (m.tags || []).join(' ').toLowerCase();
                return title.includes(query) || content.includes(query) || tagStr.includes(query);
            });
        }
        const max = limit || 5;
        if (results.length === 0) return 'No relevant memories found.';

        const listText = results
            .slice(0, max)
            .map((m, i) => formatLine(i + 1, m))
            .join('\n');
        return `Search results (showing top ${Math.min(max, results.length)} of ${results.length}):\n${listText}\n\nTo read the full content of a note, use: \`siege "memory read <id>"\`.`;
    }

    if (action === 'list') {
        const { positional, limit } = parseFlags(args);
        const page = parseInt(positional[0], 10) || 1;
        const perPage = limit || parseInt(positional[1], 10) || 5;

        if (page < 1 || perPage < 1) {
            return 'Invalid page or limit. They must be positive integers.';
        }

        const allMemories = await getAllUserMemories();
        const dynamicMemories = sortByDateDesc(allMemories.filter(m => m.name !== PROFILE_KEY));

        if (dynamicMemories.length === 0) {
            return 'No memories stored yet.';
        }

        const total = dynamicMemories.length;
        const totalPages = Math.ceil(total / perPage);

        if (page > totalPages) {
            return `Page ${page} does not exist. Total pages: ${totalPages}.`;
        }

        const start = (page - 1) * perPage;
        const paginated = dynamicMemories.slice(start, start + perPage);

        const listText = paginated
            .map((m, i) => formatLine(start + i + 1, m))
            .join('\n');

        return `Memory Notes (Page ${page}/${totalPages}, Total: ${total}):\n${listText}\n\nTo read a note: \`siege "memory read <id>"\`. To delete: \`siege "memory delete <id>"\`.`;
    }

    if (action === 'read') {
        const id = args[0];
        if (!id) return 'Please specify a memory id to read.';
        const memory = await getUserMemory(id);
        if (!memory || (!memory.content && !memory.title)) {
            return `Memory '${id}' not found. Use \`siege "memory list"\` to see available notes.`;
        }
        const title = memory.title || (memory.content || '').slice(0, 30);
        const tags = memory.tags && memory.tags.length > 0 ? `\nTags: ${memory.tags.join(', ')}` : '';
        return `Memory Note: ${title}\nID: ${memory.name}\nCreated: ${formatDate(memory.createdAt)}${tags}\n\n${memory.content}`;
    }

    if (action === 'update') {
        const { positional, tags } = parseFlags(args);
        const id = positional[0];
        if (!id) return 'Please specify a memory id to update.';
        const existing = await getUserMemory(id);
        if (!existing || !existing.content) {
            return `Memory '${id}' not found.`;
        }
        if (positional.length === 1) {
            return 'Nothing to update. Usage: memory update <id> "<new_title>" <new_content>';
        }
        const title = positional[1];
        const content = positional.slice(2).join(' ');
        if (!content.trim()) {
            return 'New content is empty. Usage: memory update <id> "<new_title>" <new_content>';
        }
        try {
            await saveUserMemory({
                ...existing,
                title,
                content,
                tags: tags && tags.length > 0 ? tags : existing.tags,
                createdAt: existing.createdAt || new Date().toISOString()
            });
        } catch (e) {
            console.error('memory update: failed', e);
            return `Failed to update memory note "${title}". Please check the connection and try again.`;
        }
        return `Memory note updated: "${title}".`;
    }

    if (action === 'delete') {
        const idOrIndex = args[0];
        if (!idOrIndex) return 'Please specify a memory id or index to delete.';

        const allMemories = await getAllUserMemories();
        const dynamicMemories = sortByDateDesc(allMemories.filter(m => m.name !== PROFILE_KEY));

        const index = parseInt(idOrIndex, 10);
        let targetName = '';

        if (!isNaN(index)) {
            if (index < 1 || index > dynamicMemories.length) {
                return `Invalid index: ${index}. Total active memories: ${dynamicMemories.length}.`;
            }
            targetName = dynamicMemories[index - 1].name;
        } else {
            const found = dynamicMemories.find(m => m.name === idOrIndex);
            if (!found) {
                return `Memory id '${idOrIndex}' not found.`;
            }
            targetName = found.name;
        }

        try {
            await deleteUserMemory(targetName);
        } catch (e) {
            console.error('memory delete: failed', e);
            return `Failed to delete memory '${targetName}'. Please check the connection and try again.`;
        }
        return `Memory '${targetName}' successfully deleted.`;
    }

    return `Unknown memory action: ${action}. Available: store, search, list, read, update, delete.`;
};
