import { ITool } from "chat-list/types/plugin";
import docApi from '@api/doc';
import { Trash2 } from 'lucide-react';

export const func = async ({ operations }: { operations: { anchor: string }[] }) => {
    if (!docApi.executeCommands) {
        return { success: false, message: 'executeCommands API is not available on this platform' };
    }
    
    const commands = operations.map((op: any) => ({
        action: 'delete' as const,
        anchor: op.anchor
    }));
    
    const result = await docApi.executeCommands(commands);
    if (result.success) {
        result.message = (result.message || '') + '\n\nIMPORTANT: The document anchors have changed. You MUST call read_document or get_document_map to refresh the anchors before the next operation.';
    }
    return result;
};

export default {
    type: 'function',
    name: 'delete_element',
    icon: Trash2,
    description: 'Delete one or more paragraphs/elements from the document. Pass an array of operations - for single operation, pass an array with one element.',
    parameters: {
        type: 'object',
        properties: {
            operations: {
                type: 'array',
                description: 'Array of delete operations. For single operation, pass [{ anchor }].',
                items: {
                    type: 'object',
                    properties: {
                        anchor: {
                            type: 'string',
                            description: 'The anchor identifier of the paragraph or table to delete, e.g., "§1" for paragraphs, "T1" for tables. Use read_document or get_document_map to find the anchor.'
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