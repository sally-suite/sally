import { ChatState, ITool } from 'chat-list/types/plugin';
import { getProjectFileService } from 'chat-list/service/file';
import { requestUserApproval } from '../../../common/approval';

function findLineByPattern(lines: string[], needle: string, label: string): number {
    for (let i = 0; i < lines.length; i++) {
        if (lines[i].trim() === needle.trim()) return i + 1;
    }
    const matches: number[] = [];
    for (let i = 0; i < lines.length; i++) {
        if (lines[i].includes(needle)) matches.push(i + 1);
    }
    if (matches.length === 0) throw new Error(`No line matching "${needle}" found for ${label}`);
    if (matches.length > 1) throw new Error(`Ambiguous: "${needle}" matches ${matches.length} lines (L${matches.join(', L')}) for ${label}. Use line instead.`);
    return matches[0];
}

const fileInsert: ITool = {
    name: 'file_insert',
    displayName: 'File Insert',
    description: `Insert or append content into a file at a specific position.
- Use 'line' to insert before a specific 1-based line number.
- Use 'before' or 'after' with a text pattern to match a line.
- Without line, before, or after, content is appended to the end of the file.
- Creates the file if it does not exist.`,
    parameters: {
        type: 'object',
        properties: {
            path: {
                type: 'string',
                description: 'The file path (relative to project root, e.g. /src/hello.py).'
            },
            content: {
                type: 'string',
                description: 'The content to insert/append.'
            },
            line: {
                type: 'number',
                description: 'Optional. Insert before this 1-based line number.'
            },
            before: {
                type: 'string',
                description: 'Optional. Insert before the first line matching this text pattern.'
            },
            after: {
                type: 'string',
                description: 'Optional. Insert after the first line matching this text pattern.'
            }
        },
        required: ['path', 'content']
    },
    formatDisplayName: (args: any) => {
        const path = args.path as string | undefined;
        if (path) {
            const leaf = path.split('/').pop() || path;
            if (args.line) {
                return `Insert at L${args.line} in ${leaf}`;
            }
            if (args.before) {
                return `Insert before "${args.before}" in ${leaf}`;
            }
            if (args.after) {
                return `Insert after "${args.after}" in ${leaf}`;
            }
            return `Append to: ${leaf}`;
        }
        return 'Insert into file';
    },
    func: async (args) => {
        const path = args.path as string;
        const content = args.content as string;
        const lineArg = args.line as number | undefined;
        const beforeArg = args.before as string | undefined;
        const afterArg = args.after as string | undefined;
        const context = args.context as ChatState | undefined;

        const fs = getProjectFileService();
        if (!fs) return 'No project selected. Please select a project first.';
        if (!path) return 'Error: path is required';
        if (content === undefined || content === null) return 'Error: content is required';

        if (context) {
            const approved = await requestUserApproval(
                `file insert into "${path}"`,
                'cli_confirm.reason_file_edit',
                context
            );
            if (!approved) return 'File insert cancelled by user.';
        }

        const exists = await fs.exists(path);
        let existingLines: string[] = [];
        if (exists) {
            const existingText = await fs.readText(path);
            existingLines = existingText.split('\n');
        }

        let newText: string;
        let insertDesc: string;

        if (lineArg !== undefined && !isNaN(lineArg)) {
            const insertIdx = Math.min(lineArg - 1, existingLines.length);
            existingLines.splice(insertIdx, 0, content);
            newText = existingLines.join('\n');
            insertDesc = `before line ${lineArg}`;
        } else if (beforeArg) {
            const targetLine = findLineByPattern(existingLines, beforeArg, 'before');
            existingLines.splice(targetLine - 1, 0, content);
            newText = existingLines.join('\n');
            insertDesc = `before L${targetLine} (${beforeArg})`;
        } else if (afterArg) {
            const targetLine = findLineByPattern(existingLines, afterArg, 'after');
            existingLines.splice(targetLine, 0, content);
            newText = existingLines.join('\n');
            insertDesc = `after L${targetLine} (${afterArg})`;
        } else {
            newText = existingLines.length > 0 ? existingLines.join('\n') + '\n' + content : content;
            insertDesc = 'at end';
        }

        await fs.writeText(path, newText);
        const newLines = newText.split('\n');
        return `Inserted ${insertDesc} in ${path}: now ${newLines.length} lines, ${newText.length} chars`;
    }
};

export default fileInsert;