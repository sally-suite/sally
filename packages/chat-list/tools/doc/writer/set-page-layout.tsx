import { ITool } from "chat-list/types/plugin";
import docApi from '@api/doc';
import { LayoutTemplate } from 'lucide-react';
import { DOC_TOOL_ANCHOR_DESC } from 'chat-list/config/doc-anchor-prompt';

export const func = async ({ operations }: { 
    operations: { 
        anchor?: string; 
        orientation?: 'landscape' | 'portrait'; 
        margin_top?: number; 
        margin_bottom?: number; 
        margin_left?: number; 
        margin_right?: number; 
        paper_size?: string; 
    }[] 
}) => {
    if (!docApi.executeCommands) {
        return { success: false, message: 'executeCommands API is not available on this platform' };
    }
    
    const commands = operations.map((op: any) => ({
        action: 'set_page_layout' as const,
        ...op
    }));
    
    const result = await docApi.executeCommands(commands);
    return result;
};

export default {
    type: 'function',
    name: 'set_page_layout',
    displayName: "Set Page Layout",
    icon: LayoutTemplate,
    description: 'Set page layout attributes like orientation, margins, and paper size for a specific section or the entire document.',
    parameters: {
        type: 'object',
        properties: {
            operations: {
                type: 'array',
                description: 'Array of page layout operations.',
                items: {
                    type: 'object',
                    properties: {
                        anchor: {
                            type: 'string',
                            description: `Optional. ${DOC_TOOL_ANCHOR_DESC} If omitted, applies to the current section or the whole document.`
                        },
                        orientation: {
                            type: 'string',
                            enum: ['landscape', 'portrait'],
                            description: 'Page orientation.'
                        },
                        margin_top: {
                            type: 'number',
                            description: 'Top margin in points.'
                        },
                        margin_bottom: {
                            type: 'number',
                            description: 'Bottom margin in points.'
                        },
                        margin_left: {
                            type: 'number',
                            description: 'Left margin in points.'
                        },
                        margin_right: {
                            type: 'number',
                            description: 'Right margin in points.'
                        },
                        paper_size: {
                            type: 'string',
                            description: 'Paper size, e.g., "A4", "Letter".'
                        }
                    }
                }
            }
        },
        required: ['operations']
    },
    func
} as unknown as ITool;
