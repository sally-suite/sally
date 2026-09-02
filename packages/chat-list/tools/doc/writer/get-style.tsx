import { ITool } from "chat-list/types/plugin";
import docApi from '@api/doc';
import { Search } from 'lucide-react';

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
                            description: 'The anchor identifier(s) of the paragraph(s), e.g. "§1", "§3", "§5,§6". Use "§0" for the document body if the document is empty. For table cells: "T1-R0-C2" (table 1, row 0, col 2).'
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
