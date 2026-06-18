import { ITool } from "chat-list/types/plugin";
import docApi from '@api/doc';
import { Maximize } from 'lucide-react';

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
                            description: 'The anchor identifier of the element to focus on. For paragraphs: "§1", "§5". For table rows: "T1-R0" (table 1, row 0). For table cells: use anchor + col. Use read_document or get_document_map to find the correct anchor.'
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
