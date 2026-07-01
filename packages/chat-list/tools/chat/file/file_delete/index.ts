import { ChatState, ITool } from 'chat-list/types/plugin';
import { getProjectFileService } from 'chat-list/service/file';
import { requestUserApproval } from '../../../common/approval';

const fileDelete: ITool = {
    name: 'file_delete',
    displayName: 'File Delete',
    description: `Delete a file or directory. Use with caution - this operation is irreversible.`,
    parameters: {
        type: 'object',
        properties: {
            path: {
                type: 'string',
                description: 'The file or directory path to delete (relative to project root).'
            }
        },
        required: ['path']
    },
    formatDisplayName: (args: any) => {
        const path = args.path as string | undefined;
        if (path) {
            const leaf = path.split('/').pop() || path;
            return `Delete: ${leaf}`;
        }
        return 'Delete file';
    },
    func: async (args) => {
        const path = args.path as string;
        const context = args.context as ChatState | undefined;

        const fs = getProjectFileService();
        if (!fs) return 'No project selected. Please select a project first.';
        if (!path) return 'Error: path is required';

        const exists = await fs.exists(path);
        if (!exists) return `File not found: ${path}`;

        if (context) {
            const approved = await requestUserApproval(
                `file delete "${path}"`,
                'cli_confirm.reason_file_delete',
                context
            );
            if (!approved) return 'File delete cancelled by user.';
        }

        await fs.deleteFile(path);
        return `Deleted: ${path}`;
    }
};

export default fileDelete;