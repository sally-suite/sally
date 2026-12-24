/**
 * parser.ts — Wiki command parser.
 *
 * Parses `wiki <action> [args...]` command strings (same style as siege/parser.ts).
 */

export type WikiAction = 'ingest' | 'search' | 'list' | 'read' | 'related' | 'note' | 'help';

export interface WikiCommand {
    action: WikiAction;
    args: string[];
}

/**
 * Simple shell-style argument split (supports double-quoted tokens).
 */
export function splitArgs(input: string): string[] {
    const args: string[] = [];
    let current = '';
    let inDoubleQuotes = false;
    let inSingleQuotes = false;

    for (const ch of input) {
        if (ch === '"' && !inSingleQuotes) {
            inDoubleQuotes = !inDoubleQuotes;
        } else if (ch === "'" && !inDoubleQuotes) {
            inSingleQuotes = !inSingleQuotes;
        } else if (/\s/.test(ch) && !inDoubleQuotes && !inSingleQuotes) {
            if (current) {
                args.push(current);
                current = '';
            }
        } else {
            current += ch;
        }
    }
    if (current) {
        args.push(current);
    }
    return args;
}

/**
 * Parse a `wiki <action> <args...>` command.
 */
export function parseWikiCommand(command: string): WikiCommand {
    const parts = splitArgs(command);
    if (parts.length === 0) {
        return { action: 'help', args: [] };
    }

    const action = parts[0].toLowerCase() as WikiAction;
    const validActions: WikiAction[] = ['ingest', 'search', 'list', 'read', 'related', 'note', 'help'];

    if (!validActions.includes(action)) {
        return { action: 'help', args: [command] };
    }

    return {
        action,
        args: parts.slice(1),
    };
}