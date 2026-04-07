import { ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc';
import { FileEdit } from 'lucide-react';
import { IDocCommand } from 'chat-list/types/api/doc';
import { sanitizeText } from 'chat-list/utils';

export const func = async ({ operations }: { operations: { anchor: string; new_text: string }[] }) => {
    if (!docApi.executeCommands) {
        return { success: false, message: 'executeCommands API is not available on this platform' };
    }

    const commands: IDocCommand[] = operations.map((op) => ({
        action: 'replace_text' as const,
        anchor: op.anchor,
        new_text: sanitizeText(op.new_text)
    }));

    return await docApi.executeCommands(commands);

};

export default {
    name: 'replace_text',
    icon: FileEdit,
    description: 'Replace the complete content of one or more paragraphs in the document. This tool supports both single and batch operations - simply provide an array with one or more replacements. IMPORTANT: The new_text parameter MUST contain the FULL updated content of the target paragraph, including all unmodified parts **AND ANY EXISTING COMMENTS/ANNOTATIONS (using <comment> tags)**, to prevent data loss. This is a complete replacement, not a partial text replacement. Use this tool when you need to rewrite entire paragraphs or sections. **CRITICAL: If the original paragraph contains <comment> tags, you MUST include them in new_text to preserve annotation history.**',
    parameters: {
        type: 'object',
        properties: {
            operations: {
                type: 'array',
                description: 'A list of text replacements to perform. Each replacement must specify an anchor (paragraph identifier) and the complete new content for that paragraph. This performs a complete paragraph replacement, not partial text replacement.',
                items: {
                    type: 'object',
                    properties: {
                        anchor: {
                            type: 'string',
                            description: 'The anchor of the paragraph to replace, e.g., "§1", "§2"'
                        },
                        new_text: {
                            type: 'string',
                            description: 'The COMPLETE new content for the paragraph. This MUST contain all the content that should be in the paragraph after replacement, including any unchanged text. This is a full replacement, not a search-and-replace operation. To prevent data loss, you must provide the full updated content.'
                        }
                    },
                    required: ['anchor', 'new_text']
                }
            }
        },
        required: ['operations']
    },
    func
} as unknown as ITool;
