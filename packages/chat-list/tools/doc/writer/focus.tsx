import { ITool } from "chat-list/types/plugin";
import docApi from '@api/doc';
import { Maximize } from 'lucide-react';
import { DOC_TOOL_ANCHOR_DESC } from 'chat-list/config/doc-anchor-prompt';

export const func = async ({ operations }: { operations: { anchor: string; col?: number }[] }) => {
    if (!docApi.executeCommands) {
        return { success: false, message: 'executeCommands API is not available on this platform' };
    }

    const commands = operations.map((op: any) => ({
        action: 'focus' as const,
        anchor: op.anchor,
        ...(op.col !== undefined ? { col: op.col } : {}),
    }));

    const result = await docApi.executeCommands(commands);
    return result;
};

export default {
    type: 'function',
    name: 'focus',
    icon: Maximize,
    description: 'Focus on one or more paragraphs, table rows, or table cells in the document by scrolling them into view. Pass an array of operations - for single operation, pass an array with one element.',
    parameters: {
        type: 'object',
        properties: {
            operations: {
                type: 'array',
                description: 'Array of focus operations. For single operation, pass [{ anchor }].',
                items: {
                    type: 'object',
                    properties: {
                        anchor: {
                            type: 'string',
                            description: DOC_TOOL_ANCHOR_DESC
                        },
                        col: {
                            type: 'number',
                            description: 'Optional. Column index (0-based) within a table row. Use with anchor "T1-R0" to focus a specific cell. Columns count left-to-right, separated by "|". [MERGE:H] and [MERGE:V] positions are not valid targets.'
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
