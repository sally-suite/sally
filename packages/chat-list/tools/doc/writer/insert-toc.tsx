import { ITool } from "chat-list/types/plugin";
import docApi from '@api/doc';
import { ListTree } from 'lucide-react';
import { DOC_TOOL_ANCHOR_DESC } from 'chat-list/config/doc-anchor-prompt';

export const func = async ({ operations }: {
    operations: {
        anchor: string;
        min_level?: number;
        max_level?: number;
        title?: string;
    }[]
}) => {
    if (!docApi.executeCommands) {
        return { success: false, message: 'executeCommands API is not available on this platform' };
    }

    const commands = operations.map((op: any) => ({
        action: 'insert_toc' as const,
        anchor: op.anchor,
        min_level: op.min_level,
        max_level: op.max_level,
        title: op.title,
    }));

    const result = await docApi.executeCommands(commands);
    if (result.success) {
        result.message = (result.message || '') + '\n\nIMPORTANT: The TOC field has been inserted but may show placeholder text. The user needs to right-click the TOC → "Update Field" (or save and re-open the document) to populate it with actual headings. After insertion, document anchors have changed — call read_document or get_document_map to refresh them before any other operation.\n\nPAGE LAYOUT: The table of contents should occupy its own separate page. Use insert_page_break to add a page break before the TOC title (if a title was provided) or before the TOC field itself, and another page break after the TOC field, so the TOC is isolated on a single page.';
    }
    return result;
};

export default {
    type: 'function',
    name: 'insert_toc',
    displayName: "Insert Table of Contents",
    icon: ListTree,
    description: 'Insert a Table of Contents (TOC) field at the specified anchor in the document. The TOC is generated from Heading 1-3 styles by default. After insertion, the user must manually update the TOC field (right-click → Update Field). Use only once per document — at document start or after the title page (anchor from read_document; ANCHOR PROTOCOL).',
    parameters: {
        type: 'object',
        properties: {
            operations: {
                type: 'array',
                description: 'Array of TOC insertion operations. For a single TOC, pass an array with exactly one element.',
                items: {
                    type: 'object',
                    properties: {
                        anchor: {
                            type: 'string',
                            description: DOC_TOOL_ANCHOR_DESC
                        },
                        min_level: {
                            type: 'number',
                            description: 'The minimum heading level to include in the TOC. Defaults to 1 (Heading 1).'
                        },
                        max_level: {
                            type: 'number',
                            description: 'The maximum heading level to include in the TOC. Defaults to 3 (Heading 3).'
                        },
                        title: {
                            type: 'string',
                            description: 'Optional title text for the TOC section (e.g., "目录", "Table of Contents"). If empty or omitted, no title paragraph is added.'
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
