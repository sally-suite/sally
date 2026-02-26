import { ChatState, ITool } from "chat-list/types/plugin";
import api from '@api/doc';
import { FileEdit } from 'lucide-react';

export const func = async ({ replacements, context }: {
    replacements: { oldText: string, newText: string, comment?: string }[],
    context: ChatState
}) => {
    if (!replacements || replacements.length === 0) {
        return 'No replacements provided.';
    }

    try {
        if (!api.replaceTextAndComment) {
            return 'Text replacement feature is not available.';
        }
        const result = await api.replaceTextAndComment(replacements);
        return result;
    } catch (e: any) {
        return `Failed to replace texts: ${e.message}`;
    }
};

export default {
    type: 'function',
    name: 'replace_text_with_comment',
    icon: FileEdit,
    description: 'Replace specific incorrect text/sentences in the document and optionally add a comment explaining the correction. You can provide multiple replacements at once.',
    parameters: {
        type: 'object',
        properties: {
            replacements: {
                type: 'array',
                description: 'A list of text replacements to perform.',
                items: {
                    type: 'object',
                    properties: {
                        oldText: {
                            type: 'string',
                            description: 'The original text or sentence in the document that needs to be replaced. Must be an exact match.'
                        },
                        newText: {
                            type: 'string',
                            description: 'The correct text to replace the old text.'
                        },
                        comment: {
                            type: 'string',
                            description: '(Optional) The comment or explanation to add to the replaced text.'
                        }
                    },
                    required: ['oldText', 'newText']
                }
            }
        },
        required: ['replacements']
    },
    func
} as unknown as ITool;
