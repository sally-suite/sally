import { ITool } from "chat-list/types/plugin";
import docApi from '@api/doc';
import { Table } from 'lucide-react';
import { sanitizeText } from 'chat-list/utils';
import description from './description.md';
import { DOC_TOOL_ANCHOR_DESC } from 'chat-list/config/doc-anchor-prompt';

export const func = async ({ operations }: { operations: { anchor: string; col: number; new_text: string }[] }) => {
    if (!docApi.executeCommands) {
        return { success: false, message: 'executeCommands API is not available on this platform' };
    }

    const commands = operations.map((op: any) => ({
        action: 'replace_cell' as const,
        anchor: op.anchor,
        col: op.col,
        new_text: sanitizeText(op.new_text)
    }));

    const result = await docApi.executeCommands(commands);
    return result;
};

export default {
    type: 'function',
    name: 'replace_cell',
    icon: Table,
    description,
    parameters: {
        type: 'object',
        properties: {
            operations: {
                type: 'array',
                description: 'Array of cell replace operations. For single operation, pass [{ anchor, col, new_text }].',
                items: {
                    type: 'object',
                    properties: {
                        anchor: {
                            type: 'string',
                            description: DOC_TOOL_ANCHOR_DESC
                        },
                        col: {
                            type: 'number',
                            description: 'The column index (0-based) of the cell to replace. For example, 0 for the first column, 1 for the second column, etc.'
                        },
                        new_text: {
                            type: 'string',
                            description: 'The new text content for the cell. IMPORTANT: This MUST contain the FULL updated content of the target cell, including all unmodified parts, to prevent data loss. For tracked changes use `<ins author="<current_user>">` and `<del author="<current_user>">` tags (same as replace_text). Do NOT include Markdown formatting symbols (##, *, numbered lists, etc.) as this content will be written back to Word document.'
                        }
                    },
                    required: ['anchor', 'col', 'new_text']
                }
            }
        },
        required: ['operations']
    },
    func
} as unknown as ITool;