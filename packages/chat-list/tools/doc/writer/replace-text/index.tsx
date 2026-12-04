import { ChatState, ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc';
import { FileEdit } from 'lucide-react';
import { buildChatMessage, sanitizeText } from 'chat-list/utils';
import description from './description.md';
import { DOC_TOOL_ANCHOR_DESC } from 'chat-list/config/doc-anchor-prompt';
import Review from 'chat-list/components/card-review';
import React from 'react';

const stripTags = (text: string) => {
    if (!text) return '';
    return text
        .replace(/<del[^>]*>[\s\S]*?<\/del>/g, '')
        .replace(/<ins[^>]*>([\s\S]*?)<\/ins>/g, '$1');
};

export const func = async ({ operations, auto_apply = false, context }: { operations: { anchor: string; new_text: string }[], auto_apply?: boolean, context: ChatState }) => {

    if (!docApi.executeCommands) {
        return { success: false, message: 'executeCommands API is not available on this platform' };
    }

    const { appendMsg, platform } = context;

    if (auto_apply) {
        const commands = operations.map(op => ({
            action: 'replace_text' as const,
            anchor: op.anchor,
            new_text: platform == 'google' ? stripTags(sanitizeText(op.new_text)) : sanitizeText(op.new_text)
        }));
        const result = await docApi.executeCommands(commands);
        const hasMultipleParagraphs = operations.some((op: any) => op.new_text && op.new_text.includes('\n'));
        let message = result.success
            ? "SUCCESS: The document has been updated with the new content."
            : `FAILED: Could not update document. ${result.message}`;

        if (result.success && hasMultipleParagraphs) {
            message += '\n\n**IMPORTANT**: Multiple paragraphs were inserted, shifting document anchors. You **MUST** call `read_document` or `get_document_map` to refresh anchors before next operation.';
        }
        return {
            success: result.success,
            message
        };
    }

    appendMsg(buildChatMessage(
        <Review
            operations={operations}
        />,
        'card'
    ))

    const hasMultipleParagraphs = operations.some((op: any) => op.new_text && op.new_text.includes('\n'));
    let message = "I have staged the text replacements for your review. (Please provide a very brief response in the chat, simply reminding the user to review and apply the changes in the card below) **PENDING**: No changes have been made to the document yet. Please review the changes in the card above and click **Replace** to update the document.";

    message += '\n\n**CRITICAL INSTRUCTION**: DO NOT make any further `replace_text` tool calls right now! You MUST FULLY STOP and wait for the user to confirm and apply these changes first. If you queue up another card now, its anchors will be incorrect. Output your brief text response and end your turn immediately.';

    if (hasMultipleParagraphs) {
        message += '\n\n**IMPORTANT NOTE FOR LATER**: Because these changes involve multiple paragraphs, they will cause document anchors to shift. Once the user confirms the changes, you **MUST** call `read_document` or `get_document_map` to refresh the anchors before your next operation.';
    }

    return {
        success: true,
        message
    };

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
                description: 'A list of text replacements to perform.',
                items: {
                    type: 'object',
                    properties: {
                        anchor: {
                            type: 'string',
                            description: DOC_TOOL_ANCHOR_DESC
                        },
                        new_text: {
                            type: 'string',
                            description: 'The updated content for the paragraph. You MUST use <ins author="<current_user>"> and <del author="<current_user>"> tags to represent changes, where "<current_user>" is replaced with the user name from User Personal Profile. The content should include the full paragraph with tracked changes.'
                        }
                    },
                    required: ['anchor', 'new_text']
                }
            },
            auto_apply: {
                type: 'boolean',
                description: 'If true, the changes will be applied directly to the document. If false (default), the changes will be staged for user review in a card.',
                default: false
            }
        },
        required: ['operations']
    },
    func
} as unknown as ITool;

