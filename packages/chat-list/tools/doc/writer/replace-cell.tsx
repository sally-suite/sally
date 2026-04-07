import { ITool } from "chat-list/types/plugin";
import docApi from '@api/doc';
import { Table } from 'lucide-react';
import { sanitizeText } from 'chat-list/utils';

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
    description: 'Replace the content of one or more cells in tables. The anchor identifies the row, and col identifies the column index (0-based). IMPORTANT: The new_text MUST contain the FULL updated content of the cell, including all unmodified parts **AND ANY EXISTING COMMENTS/ANNOTATIONS (using <comment> tags)**, to prevent data loss. **CRITICAL: If the original cell contains <comment> tags (inline annotation syntax), you MUST include them in new_text to preserve annotation history.** ',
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
                            description: 'The anchor identifier of the table row, e.g., "§1", "§2-R1". Use read_document or get_document_map to find the anchor.'
                        },
                        col: {
                            type: 'number',
                            description: 'The column index (0-based) of the cell to replace. For example, 0 for the first column, 1 for the second column, etc.'
                        },
                        new_text: {
                            type: 'string',
                            description: 'The new text content for the cell. IMPORTANT: This MUST contain the FULL updated content of the target cell, including all unmodified parts, to prevent data loss. Do NOT include Markdown formatting symbols (##, *, numbered lists, etc.) as this content will be written back to Word document.'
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