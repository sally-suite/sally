import { ITool } from "chat-list/types/plugin";
import docApi from '@api/doc';
import { Highlighter } from 'lucide-react';

export const func = async ({ operations }: { operations: { anchor: string; new_style: string }[] }) => {
    if (!docApi.executeCommands) {
        return { success: false, message: 'executeCommands API is not available on this platform' };
    }
    
    const commands = operations.map((op: any) => ({
        action: 'change_style' as const,
        anchor: op.anchor,
        new_style: op.new_style
    }));
    
    const result = await docApi.executeCommands(commands);
    return result;
};

export default {
    type: 'function',
    name: 'change_style',
    icon: Highlighter,
    description: 'Change the style of one or more paragraphs/elements in the document. Common styles include: H1, H2, H3, P (paragraph), Title, etc. Pass an array of operations - for single operation, pass an array with one element.',
    parameters: {
        type: 'object',
        properties: {
            operations: {
                type: 'array',
                description: 'Array of style change operations. For single operation, pass [{ anchor, new_style }].',
                items: {
                    type: 'object',
                    properties: {
                        anchor: {
                            type: 'string',
                            description: 'The anchor identifier of the paragraph or element to modify, e.g., "§1", "§2-R1". Use read_document or get_document_map to find the anchor.'
                        },
                        new_style: {
                            type: 'string',
                            description: 'The new style to apply, e.g., "H1", "H2", "H3", "P" (paragraph), "Title", etc.'
                        }
                    },
                    required: ['anchor', 'new_style']
                }
            }
        },
        required: ['operations']
    },
    func
} as unknown as ITool;