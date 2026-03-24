import { ITool } from "chat-list/types/plugin";
import docApi from '@api/doc';
import { ArrowDown } from 'lucide-react';
import { sanitizeText } from 'chat-list/utils';

export const func = async ({ operations }: { operations: { anchor: string; style: string; text: string }[] }) => {
    if (!docApi.executeCommands) {
        return { success: false, message: 'executeCommands API is not available on this platform' };
    }

    const commands = operations.map((op: any) => ({
        action: 'insert_after' as const,
        anchor: op.anchor,
        style: op.style,
        text: sanitizeText(op.text)
    }));

    const result = await docApi.executeCommands(commands);
    return result;
};

export default {
    type: 'function',
    name: 'insert_after',
    icon: ArrowDown,
    description: 'Insert new text after one or more paragraphs/elements in the document. The text will be inserted with the specified style. Pass an array of operations - for single operation, pass an array with one element.',
    parameters: {
        type: 'object',
        properties: {
            operations: {
                type: 'array',
                description: 'Array of insert operations. For single operation, pass [{ anchor, style, text }].',
                items: {
                    type: 'object',
                    properties: {
                        anchor: {
                            type: 'string',
                            description: 'The anchor identifier of the paragraph or element after which to insert, e.g., "§1", "§2-R1". Use read_document or get_document_map to find the anchor. If the document is empty or you want to insert at the very beginning, use "§0".'
                        },
                        style: {
                            type: 'string',
                            description: 'The style to apply to the inserted text, e.g., "H1", "H2", "H3", "P" (paragraph), "Title", etc.'
                        },
                        text: {
                            type: 'string',
                            description: 'The content to insert. Supports full Markdown syntax, including paragraphs, lists, tables, bold/italic text, and code blocks. You can include multiple segments or paragraphs in a single text string.'
                        }
                    },
                    required: ['anchor', 'style', 'text']
                }
            }
        },
        required: ['operations']
    },
    func
} as unknown as ITool;