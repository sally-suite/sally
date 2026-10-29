import { ITool } from "chat-list/types/plugin";
import docApi from '@api/doc';
import { Search } from 'lucide-react';
import { DOC_TOOL_ANCHOR_DESC } from 'chat-list/config/doc-anchor-prompt';

export const func = async ({ operations }: {
    operations: {
        anchor: string;
    }[]
}) => {
    if (!docApi.executeCommands) {
        return { success: false, message: 'executeCommands API is not available on this platform' };
    }

    const commands = operations.map((op) => ({
        action: 'get_style' as const,
        anchor: op.anchor,
    }));

    const result = await docApi.executeCommands(commands as any);
    return result;
};

export default {
    type: 'function',
    name: 'get_style',
    icon: Search,
    description: 'Get the style attributes of specific paragraphs in the document by their anchors. Returns the style configurations including font, size, spacing, etc. Pass an array of operations.',
    parameters: {
        type: 'object',
        properties: {
            operations: {
                type: 'array',
                description: 'Array of paragraph anchors to get styles for.',
                items: {
                    type: 'object',
                    properties: {
                        anchor: {
                            type: 'string',
                            description: DOC_TOOL_ANCHOR_DESC
                        }
                    },
                    required: ['anchor']
                }
            }
        },
        required: ['operations']
    },
    func
} as unknown as ITool;
