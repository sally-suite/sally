import { ITool } from "chat-list/types/plugin";
import docApi from '@api/doc';
import { Scissors } from 'lucide-react';

export const func = async ({ operations }: { operations: { anchor: string; position?: 'before' | 'after' }[] }) => {
    if (!docApi.executeCommands) {
        return { success: false, message: 'executeCommands API is not available on this platform' };
    }

    const commands = operations.map((op: any) => ({
        action: 'insert_page_break' as const,
        anchor: op.anchor,
        position: op.position || 'after',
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
    formatDisplayName: (args:any) => {
        const { operations } = args;
        if (!operations || operations.length === 0) return `Insert Element`;

        const { position = 'after', anchor } = operations[0];

        return `Insert Page Break ${position} [${anchor}](${anchor})`;
    },
    icon: Scissors,
    description: 'Insert a page break before or after a specific paragraph. Pass an array of operations - for single operation, pass an array with one element. Each insertion changes document anchors, so refresh anchors before the next operation. Use position "before" to insert the break before the anchor paragraph (pushing it to the next page), or "after" (default) to insert after it.',
    parameters: {
        type: 'object',
        properties: {
            operations: {
                type: 'array',
                description: 'Array of page break insertion operations. For single operation, pass [{ anchor, position }].',
                items: {
                    type: 'object',
                    properties: {
                        anchor: {
                            type: 'string',
                            description: 'The anchor identifier of the paragraph to insert the page break relative to, e.g., "§1", "§2". Use read_document or get_document_map to find the anchor.'
                        },
                        position: {
                            type: 'string',
                            enum: ['before', 'after'],
                            description: 'Where to insert the page break relative to the anchor paragraph. "before" inserts the break before the paragraph (pushing this paragraph to the next page). "after" (default) inserts the break after the paragraph.'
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
