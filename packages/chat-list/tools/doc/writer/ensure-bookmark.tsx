import { ITool } from "chat-list/types/plugin";
import docApi from '@api/doc';
import { Bookmark } from 'lucide-react';
import { DOC_TOOL_ANCHOR_DESC } from 'chat-list/config/doc-anchor-prompt';

export const func = async ({ operations }: { operations: { anchor: string; bookmarkName?: string }[] }) => {
    if (!docApi.executeCommands) {
        return { success: false, message: 'executeCommands API is not available on this platform' };
    }

    const commands = operations.map((op) => ({
        action: 'ensure_bookmark' as const,
        anchor: op.anchor,
        bookmarkName: op.bookmarkName
    }));

    const result = await docApi.executeCommands(commands as any);
    return result;
};

export default {
    type: 'function',
    name: 'ensure_bookmark',
    icon: Bookmark,
    description: 'Ensure a bookmark exists on one or more paragraphs by anchor. If a bookmark already exists, it will be returned. Pass an array of operations.',
    parameters: {
        type: 'object',
        properties: {
            operations: {
                type: 'array',
                description: 'Array of ensure bookmark operations. For single operation, pass [{ anchor, bookmarkName? }].',
                items: {
                    type: 'object',
                    properties: {
                        anchor: {
                            type: 'string',
                            description: DOC_TOOL_ANCHOR_DESC
                        },
                        bookmarkName: {
                            type: 'string',
                            description: 'Optional custom bookmark name. If omitted, a default name will be generated.'
                        }
                    },
                    required: ['anchor']
                }
            }
        },
        required: ['operations']
    },
    func
} as unknown as ITool;
