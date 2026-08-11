import { ITool } from "chat-list/types/plugin";
import docApi from '@api/doc';
import { Link2 } from 'lucide-react';

export const func = async ({ operations }: { operations: { anchor: string; text: string; bookmarkName: string; displayText?: string; superscript?: boolean }[] }) => {
    if (!docApi.executeCommands) {
        return { success: false, message: 'executeCommands API is not available on this platform' };
    }

    const commands = operations.map((op) => ({
        action: 'add_cross_ref' as const,
        anchor: op.anchor,
        text: op.text,
        bookmarkName: op.bookmarkName,
        displayText: op.displayText,
        superscript: op.superscript
    }));

    const result = await docApi.executeCommands(commands as any);
    return result;
};

export default {
    type: 'function',
    name: 'add_cross_ref',
    icon: Link2,
    description: 'Insert a cross-reference (Word REF field) pointing to an existing bookmark, at a position inside a paragraph WITHOUT replacing the original text. The bookmark must already exist (use ensure_bookmark first). The field\'s displayed value is computed automatically by the editor (e.g. the referenced text). Pass an array of operations.',
    parameters: {
        type: 'object',
        properties: {
            operations: {
                type: 'array',
                description: 'Array of add cross-reference operations. For single operation, pass [{ anchor, text, bookmarkName, displayText?, superscript? }].',
                items: {
                    type: 'object',
                    properties: {
                        anchor: {
                            type: 'string',
                            description: 'The anchor identifier of the paragraph containing the text, e.g. "§1". Use read_document or get_document_map to find the anchor.'
                        },
                        text: {
                            type: 'string',
                            description: 'The exact text within the paragraph after which the cross-reference will be inserted. The field is inserted right after this text (the original text is NOT replaced).'
                        },
                        bookmarkName: {
                            type: 'string',
                            description: 'The name of the existing bookmark to reference. It must already exist in the document (create it with ensure_bookmark first).'
                        },
                        displayText: {
                            type: 'string',
                            description: 'Optional desired display text (e.g. "[1]"). NOTE: currently informational only — the field\'s displayed value is computed automatically by the editor and displayText cannot be forced.'
                        },
                        superscript: {
                            type: 'boolean',
                            description: 'Optional. If true, render the inserted cross-reference as superscript.'
                        }
                    },
                    required: ['anchor', 'text', 'bookmarkName']
                }
            }
        },
        required: ['operations']
    },
    func
} as unknown as ITool;
