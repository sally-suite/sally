import { ITool } from "chat-list/types/plugin";
import docApi from '@api/doc';
import { Scissors } from 'lucide-react';

export const func = async ({ operations }: { operations: { anchor: string }[] }) => {
    if (!docApi.executeCommands) {
        return { success: false, message: 'executeCommands API is not available on this platform' };
    }
    
    const commands = operations.map((op: any) => ({
        action: 'insert_page_break' as const,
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
    name: 'insert_page_break',
    displayName: "Insert Page Break",
    icon: Scissors,
    description: 'Insert a page break after a specific paragraph or element. Pass an array of operations - for single operation, pass an array with one element. Each insertion changes document anchors, so refresh anchors before the next operation.',
    parameters: {
        type: 'object',
        properties: {
            operations: {
                type: 'array',
                description: 'Array of page break insertion operations. For single operation, pass [{ anchor }].',
                items: {
                    type: 'object',
                    properties: {
                        anchor: {
                            type: 'string',
                            description: 'The anchor identifier of the paragraph or element after which to insert the page break, e.g., "§1", "§2-R1". Use read_document or get_document_map to find the anchor.'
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
