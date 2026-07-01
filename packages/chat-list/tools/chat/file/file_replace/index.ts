import { ChatState, ITool } from 'chat-list/types/plugin';
import { getProjectFileService } from 'chat-list/service/file';
import { requestUserApproval } from '../../../common/approval';

function replaceText(source: string, oldText: string, newText: string): string {
    if (!oldText) throw new Error('old_text is required for replace');
    const idx = source.indexOf(oldText);
    if (idx === -1) throw new Error(`Text to replace not found in file: "${oldText.substring(0, 80)}"`);
    const secondIdx = source.indexOf(oldText, idx + 1);
    if (secondIdx !== -1) throw new Error(`Ambiguous: the old text appears more than once in the file. Use a more specific (larger) old_text string.`);
    return source.slice(0, idx) + newText + source.slice(idx + oldText.length);
}

const fileReplace: ITool = {
    name: 'file_replace',
    displayName: 'File Replace',
    description: `Replace a specific text occurrence in a file. The old_text must be unique in the file (appear exactly once).
If the text appears multiple times, provide a larger surrounding context to make it unique.`,
    parameters: {
        type: 'object',
        properties: {
            path: {
                type: 'string',
                description: 'The file path (relative to project root, e.g. /src/hello.py).'
            },
            old_text: {
                type: 'string',
                description: 'The exact text to replace. Must be unique in the file.'
            },
            new_text: {
                type: 'string',
                description: 'The replacement text.'
            }
        },
        required: ['path', 'old_text', 'new_text']
    },
    formatDisplayName: (args: any) => {
        const path = args.path as string | undefined;
        if (path) {
            const leaf = path.split('/').pop() || path;
            return `Replace in: ${leaf}`;
        }
        return 'Replace in file';
    },
    func: async (args) => {
        const path = args.path as string;
        const oldText = args.old_text as string;
        const newText = args.new_text as string;
        const context = args.context as ChatState | undefined;

        const fs = getProjectFileService();
        if (!fs) return 'No project selected. Please select a project first.';
        if (!path) return 'Error: path is required';
        if (!oldText) return 'Error: old_text is required';

        if (context) {
            const approved = await requestUserApproval(
                `file replace in "${path}"`,
                'cli_confirm.reason_file_edit',
                context
            );
            if (!approved) return 'File replace cancelled by user.';
        }

        const existing = await fs.readText(path);
        const result = replaceText(existing, oldText, newText);
        await fs.writeText(path, result);
        return `Replaced in ${path}: ${result.length} chars`;
    }
};

export default fileReplace;