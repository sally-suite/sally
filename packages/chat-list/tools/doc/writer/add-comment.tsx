import { ITool } from "chat-list/types/plugin";
import docApi from '@api/doc';
import { MessageSquare } from 'lucide-react';
import { sanitizeText } from 'chat-list/utils';

export const func = async ({ operations }: { operations: { anchor: string; text: string; comment: string }[] }) => {
    if (!docApi.executeCommands) {
        return { success: false, message: 'executeCommands API is not available on this platform' };
    }
    
    const commands = operations.map((op: any) => ({
        action: 'add_comment' as const,
        anchor: op.anchor,
        text: sanitizeText(op.text),
        comment: sanitizeText(op.comment)
    }));
    
    const result = await docApi.executeCommands(commands);
    return result;
};

export default {
    type: 'function',
    name: 'add_comment',
    icon: MessageSquare,
    description: 'Add comments to one or more texts in the document. The tool will search for the specified text and attach a comment to it. Pass an array of operations - for single operation, pass an array with one element.',
    parameters: {
        type: 'object',
        properties: {
            operations: {
                type: 'array',
                description: 'Array of add comment operations. For single operation, pass [{ anchor, text, comment }].',
                items: {
                    type: 'object',
                    properties: {
                        anchor: {
                            type: 'string',
                            description: 'The anchor identifier of the paragraph or table cell containing the text, e.g., "§1" for paragraphs, "T1-R0-C2" for a table cell (table 1, row 0, column 2, rows and columns are 0-based). Use read_document or get_document_map to find the anchor.'
                        },
                        text: {
                            type: 'string',
                            description: 'The text to search and annotate. This should match the exact text in the document.'
                        },
                        comment: {
                            type: 'string',
                            description: 'The comment content to add to the selected text.'
                        }
                    },
                    required: ['anchor', 'text', 'comment']
                }
            }
        },
        required: ['operations']
    },
    func
} as unknown as ITool;