
export interface SiegeCommand {
    type: 'tool' | 'skill' | 'task' | 'memory' | 'file' | 'session' | 'help';
    action: string;
    args: string[];
}

export function splitCommandArgs(command: string): string[] {
    const args: string[] = [];
    let current = '';
    let inDoubleQuotes = false;
    let inSingleQuotes = false;

    for (let i = 0; i < command.length; i++) {
        const char = command[i];

        // Handle escape sequences inside quotes
        if (char === '\\' && (inDoubleQuotes || inSingleQuotes) && i + 1 < command.length) {
            const next = command[i + 1];
            if (next === '"' || next === "'" || next === '\\') {
                // Consume the backslash and emit the escaped character literally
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
    if (current) {
        args.push(current);
    }
    return args;
}

export function parseCommand(command: string): SiegeCommand {
    const parts = splitCommandArgs(command);
    if (parts.length === 0) {
        return { type: 'help', action: '', args: [] };
    }

    const type = parts[0].toLowerCase() as SiegeCommand['type'];
    const action = parts[1]?.toLowerCase() || '';
    const args = parts.slice(2);

    return { type, action, args };
}
