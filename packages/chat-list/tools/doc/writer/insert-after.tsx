import { ChatState, ITool } from "chat-list/types/plugin";
import docApi from '@api/doc';
import { ArrowDown } from 'lucide-react';
import { buildHtml, sanitizeText } from 'chat-list/utils';

export const func = async ({ operations, context }: { operations: { anchor: string; style: string; text: string }[], context: ChatState }) => {
    if (!docApi.executeCommands) {
        return { success: false, message: 'executeCommands API is not available on this platform' };
    }
    const { platform } = context;
    let opts = operations;
    if (platform == 'google') {
        opts = await Promise.all(operations.map(async (op: any) => {
            const newText = await buildHtml(sanitizeText(op.text));
            return { ...op, text: newText };
        }));
    } else {
        opts = operations.map(op => ({
            ...op,
            text: sanitizeText(op.text)
        }))
    }
    const commands = opts.map((op: any) => ({
        action: 'insert_after' as const,
        anchor: op.anchor,
        style: op.style,
        text: op.text
    }));

    const result = await docApi.executeCommands(commands);
    if (result.success) {
        result.message = (result.message || '') + '\n\nIMPORTANT: The document anchors have changed. You MUST call read_document or get_document_map to refresh the anchors before the next insertion or any other operation.';
    }
    return result;
};

export default {
    type: 'function',
    name: 'insert_after',
    displayName: "Edit Document",
    icon: ArrowDown,
    description: 'Insert new text after a paragraph or element. IMPORTANT: Perform ONLY ONE insert operation per call. Each insertion changes document anchors, so you must call read_document or get_document_map to refresh anchors before the next insertion.',
    parameters: {
        type: 'object',
        properties: {
            operations: {
                type: 'array',
                description: 'A list containing EXACTLY ONE insert operation. Do NOT include multiple operations in one call because each insertion changes document anchors, making subsequent operations in the same batch inaccurate. Always refresh anchors (read_document) after each call.',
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