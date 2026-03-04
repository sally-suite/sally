import { ChatState, ITool } from "chat-list/types/plugin";
import api from '@api/doc';
import { FileEdit } from 'lucide-react';
import { buildChatMessage } from "chat-list/utils";

export const func = async ({ replacements, context }: {
    replacements: { oldText: string, newText: string, comment?: string }[],
    context: ChatState
}) => {
    const { appendMsg } = context;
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
        // 替换失败，显示给用户，让用户手动替换
        const failedReplacements = replacements.map(r => `Replace\n\n${r.oldText}\n\nwith\n\n${r.newText}`).join('\n\n----\n\n');
        appendMsg(buildChatMessage(failedReplacements,'text','assistant'));
        // 返回英文：使用API替换失败，相关内容已经显示给用户，让用户手动替换，
        return `The replacement using the API failed. The relevant content has been displayed to the user for manual replacement.`
    }
};

export default {
    type: 'function',
    name: 'replace_text_with_comment',
    icon: FileEdit,
    description: 'Replace specific incorrect text/sentences in the document and optionally add a comment explaining the correction. You can provide multiple replacements at once. IMPORTANT: The replacement texts (both oldText and newText) must NOT include any Markdown formatting symbols such as ## (headings), * (bullets), numbered lists, or other Markdown syntax, because the document will be converted back to Word format.',
    parameters: {
        type: 'object',
        properties: {
            replacements: {
                type: 'array',
                description: 'A list of text replacements to perform. All text values must NOT contain Markdown formatting symbols (##, *, numbered lists, etc.) since the content will be written back to Word document.',
                items: {
                    type: 'object',
                    properties: {
                        oldText: {
                            type: 'string',
                            description: 'The original text or sentence in the document that needs to be replaced. Must be an exact match. Do NOT include Markdown formatting symbols (## for headings, * for bullets, numbered lists, etc.) as this content will be written back to Word document.'
                        },
                        newText: {
                            type: 'string',
                            description: 'The correct text to replace the old text. Do NOT include Markdown formatting symbols (## for headings, * for bullets, numbered lists, etc.) as this content will be written back to Word document.'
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
