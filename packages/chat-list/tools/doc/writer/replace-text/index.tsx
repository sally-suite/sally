import { ChatState, ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc';
import { FileEdit } from 'lucide-react';
import { IDocCommand } from 'chat-list/types/api/doc';
import { buildChatMessage, sanitizeText } from 'chat-list/utils';
import description from './description.md';
import Review from 'chat-list/components/card-review';
import React from 'react';

export const func = async ({ operations, context }: { operations: { anchor: string; new_text: string }[], context: ChatState }) => {

    if (!docApi.executeCommands) {
        return { success: false, message: 'executeCommands API is not available on this platform' };
    }

    const { appendMsg } = context;

    appendMsg(buildChatMessage(
        <Review
            text=""
            onApply={() => {

            }}
            onDismiss={() => {

            }}
        />
    ))

    const commands: IDocCommand[] = operations.map((op) => ({
        action: 'replace_text' as const,
        anchor: op.anchor,
        new_text: sanitizeText(op.new_text)
    }));

    const result = await docApi.executeCommands(commands);
    const hasMultipleParagraphs = commands.some((cmd: any) => cmd.new_text && cmd.new_text.includes('\n'));
    if (result.success && hasMultipleParagraphs) {
        result.message = (result.message || '') + '\n\nIMPORTANT: If the new text contained multiple paragraphs, the document anchors may have changed. You MUST call read_document or get_document_map to refresh the anchors before the next operation.';
    }
    return result;

};

export default {
    name: 'replace_text',
    icon: FileEdit,
    description,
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
                            description: 'The COMPLETE new content for the paragraph. This MUST contain all the content that should be in the paragraph after replacement, including any unchanged text. This is a full replacement, not a search-and-replace operation. To prevent data loss, you must provide the full updated content including any existing comments/annotations (using <comment> tags).'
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
