



import { ITool } from 'chat-list/types/plugin';
import { readDoc } from 'chat-list/utils/ooxml-reader';
import description from './description.md';
import React from 'react';
import { DOC_TOOL_READ_RANGE_ANCHOR_DESC, DOC_READ_TOOL_HINT } from 'chat-list/config/doc-anchor-prompt';

const MAX_LENGTH_THRESHOLD = 20000; // 50K characters threshold

export const main: ITool['func'] = async ({ context, ...options }: any): Promise<any> => {
    const {
        start_anchor = null,
        end_anchor = null,
        around_keyword = null,
        return_metadata = false,
        context_blocks = 50,
        include_images = false
    } = options;

    const TOOL_HINT = DOC_READ_TOOL_HINT
        + (include_images
            ? 'Images in the document have been extracted and saved to the project folder. Each image placeholder has been replaced with its real file path in the `![imageN](path)` markdown above. Other tools can read these image files directly from the project folder.)'
            : 'If the content contains an image placeholder like `[§15|IMG] ![image1](placeholder)` and you need the actual image, call `read_document` again with `include_images=true` (e.g., with `start_anchor="§15"` and `end_anchor="§15"` to limit scope) to extract the images to the project folder and get their real file paths.)');

    const hasRange =
        start_anchor !== null || end_anchor !== null || around_keyword !== null;

    const res = await readDoc({
        start_anchor,
        end_anchor,
        around_keyword,
        return_metadata,
        context_blocks,
        include_images,
    });

    if (!res.success) {
        return res;
    }

    const baseContent = res.content ?? '';

    // Full-document read: enforce length limit (range/keyword reads stay partial).
    if (!hasRange && baseContent.length > MAX_LENGTH_THRESHOLD) {
        return `# Alert:\n\nThe document is too long (${Math.round(baseContent.length / 1000)}K characters, limit is ${Math.round(MAX_LENGTH_THRESHOLD / 1000)}K). \n\nPlease use the \`get_document_map\` tool first to understand the document structure, then call \`read_document\` with specific \`start_anchor\` and \`end_anchor\` or \`around_keyword\` parameters to read the relevant sections.\n\nExample:\n1. Call \`get_document_map\` to see the document overview\n2. Find the section you're interested in\n3. Call \`read_document\` with \`start_anchor="§1"\` and \`end_anchor="§10"\` or \`around_keyword="your keyword"\` to read that section`;
    }

    if (!baseContent) {
        return 'No content found in the document.' + TOOL_HINT;
    }

    const contentWithHint = baseContent + TOOL_HINT;

    if (return_metadata || hasRange) {
        const metaBlock = res.metadata
            ? `\n\n---\n[Read metadata]\n${JSON.stringify(res.metadata, null, 2)}`
            : '';
        return {
            ...res,
            content: contentWithHint + metaBlock,
        };
    }

    return contentWithHint;
};

export default {
    "name": "read_document",
    "description": description,
    formatDisplayName: (args: any) => {
        const { start_anchor, end_anchor, around_keyword } = args;

        if (around_keyword) {
            return `Read document around "${around_keyword}"`;
        }

        if (start_anchor && end_anchor) {
            return `Read document [${start_anchor}](${start_anchor}) ~ [${end_anchor}](${end_anchor})`;
        }

        if (start_anchor) {
            return `Read document from [${start_anchor}](${start_anchor})`;
        }

        if (end_anchor) {
            return `Read document to [${end_anchor}](${end_anchor})`;
        }

        return `Read full document`;
    },
    "parameters": {
        "type": "object",
        "properties": {
            "start_anchor": {
                "type": "string",
                "description": DOC_TOOL_READ_RANGE_ANCHOR_DESC,
                "default": null
            },
            "end_anchor": {
                "type": "string",
                "description": DOC_TOOL_READ_RANGE_ANCHOR_DESC,
                "default": null
            },
            "around_keyword": {
                "type": "string",
                "description": "Optional: Find and read content around this keyword. Returns surrounding context blocks. Useful when you know what to find but not where.",
                "default": null
            },
            "context_blocks": {
                "type": "integer",
                "description": "When using around_keyword, how many blocks/paragraphs before and after to include (default: 50)",
                "default": 50
            },
            "return_metadata": {
                "type": "boolean",
                "default": false
            },
            "include_images": {
                "type": "boolean",
                "description": "Optional: Extract document images to the project folder and return their real file paths in the content (default: false, only placeholders are returned). Extraction is time-consuming, so only enable when image content is actually needed.",
                "default": false
            }
        },
        "required": []
    },
    func: main
} as unknown as ITool;
