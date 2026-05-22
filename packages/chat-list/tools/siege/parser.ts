
export interface SiegeCommand {
    type: 'tool' | 'skill' | 'task' | 'memory' | 'file' | 'session' | 'help';
    action: string;
    args: string[];
}

export function parseCommand(command: string): SiegeCommand {
    const parts = command.trim().split(/\s+/);
    if (parts.length === 0) {
        return { type: 'help', action: '', args: [] };
    }

    const type = parts[0].toLowerCase() as SiegeCommand['type'];
    const action = parts[1]?.toLowerCase() || '';
    const args = parts.slice(2);

    return { type, action, args };
}
