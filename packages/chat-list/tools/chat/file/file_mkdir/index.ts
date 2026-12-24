import { ITool } from 'chat-list/types/plugin';
import { getProjectFileService } from 'chat-list/service/file';

const fileMkdir: ITool = {
    name: 'file_mkdir',
    displayName: 'File Mkdir',
    description: `Create a new directory. Creates parent directories as needed.`,
    parameters: {
        type: 'object',
        properties: {
            path: {
                type: 'string',
                description: 'The directory path to create (relative to project root, e.g. /src/lib).'
            }
        },
        required: ['path']
    },
    formatDisplayName: (args: any) => {
        const path = args.path as string | undefined;
        if (path) {
            return `Mkdir: ${path}`;
        }
        return 'Create directory';
    },
    func: async (args) => {
        const path = args.path as string;

        const fs = getProjectFileService();
        if (!fs) return 'No project selected. Please select a project first.';
        if (!path) return 'Error: path is required';

        await fs.mkdir(path);
        return `Created directory: ${path}`;
    }
};

export default fileMkdir;