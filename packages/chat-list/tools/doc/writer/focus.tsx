import { ITool } from "chat-list/types/plugin";
import docApi from '@api/doc';
import { Maximize } from 'lucide-react';

export const func = async ({ operations }: { operations: { anchor: string }[] }) => {
    if (!docApi.executeCommands) {
        return { success: false, message: 'executeCommands API is not available on this platform' };
    }
    
    const commands = operations.map((op: any) => ({
        action: 'focus' as const,
        anchor: op.anchor,
    }));
    
    const result = await docApi.executeCommands(commands);
    return result;
};

export default {
    type: 'function',
    name: 'focus',
    icon: Maximize,
    description: 'Focus on one or more paragraphs or elements in the document by scrolling them into view. Pass an array of operations - for single operation, pass an array with one element.',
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
                            description: 'The anchor identifier of the paragraph or element to focus on, e.g., "§1", "§2-R1". Use read_document or get_document_map to find the anchor.'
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
