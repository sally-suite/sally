/**
 * parser.ts — Wiki 命令解析器
 *
 * 解析 `wiki <action> [args...]` 格式的命令字符串。
 * 风格同 siege/parser.ts。
 */

export type WikiAction = 'ingest' | 'search' | 'list' | 'read' | 'related' | 'note' | 'help';

export interface WikiCommand {
    action: WikiAction;
    args: string[];
}

/**
 * 简单 shell 风格参数拆分（支持双引号包裹的参数）。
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
 * 解析 `wiki <action> <args...>` 命令。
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