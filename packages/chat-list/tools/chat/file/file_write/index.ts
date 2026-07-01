import { ChatState, ITool } from 'chat-list/types/plugin';
import { getProjectFileService } from 'chat-list/service/file';
import { requestUserApproval } from '../../../common/approval';

const fileWrite: ITool = {
    name: 'file_write',
    displayName: 'File Write',
    description: `Create a new file or overwrite an existing file with the given content. 
Use this to write any text-based file (code, markdown, config, etc.). 
The content should be the complete file content as a string.`,
    parameters: {
        type: 'object',
        properties: {
            path: {
                type: 'string',
                description: 'The file path (relative to project root, e.g. /src/hello.py).'
            },
            content: {
                type: 'string',
                description: 'The complete file content to write.'
            }
        },
        required: ['path', 'content']
    },
    formatDisplayName: (args: any) => {
        const path = args.path as string | undefined;
        if (path) {
            const leaf = path.split('/').pop() || path;
            return `Write: ${leaf}`;
        }
        return 'Write file';
    },
    func: async (args) => {
        const path = args.path as string;
        const content = args.content as string;
        const context = args.context as ChatState | undefined;

        const fs = getProjectFileService();
        if (!fs) {
            return 'No project selected. Please select a project first.';
        }
        if (!path) return 'Error: path is required';
        if (content === undefined || content === null) return 'Error: content is required';

        if (context) {
            const approved = await requestUserApproval(
                `file write "${path}"`,
                'cli_confirm.reason_file_write',
                context
            );
            if (!approved) return 'File write cancelled by user.';
        }

        await fs.writeText(path, content);
        const lines = content.split('\n');
        return `Written to ${path}: ${lines.length} lines, ${content.length} chars`;
    }
};

export default fileWrite;