



import { ITool, ChatState } from 'chat-list/types/plugin';
import docApi from '@api/doc';
import { readDoc } from 'chat-list/utils/ooxml-reader';
import description from './description.md';
import React from 'react';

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

    const TOOL_HINT = '\n\n---\n\n(Hint: When citing document content, extract the `§N` from `[§N|STYLE]` prefixes and ALWAYS use the clickable Markdown link format `[§N](§N)` (e.g., `[§2](§2)`).\n\n'
        + (include_images
            ? 'Images in the document have been extracted and saved to the project folder. Each image placeholder has been replaced with its real file path in the `![imageN](path)` markdown above. Other tools can read these image files directly from the project folder.)'
            : 'If the content contains an image placeholder like `[§15|IMG] ![image1](placeholder)` and you need the actual image, call `read_document` again with `include_images=true` (e.g., with `start_anchor="§15"` and `end_anchor="§15"` to limit scope) to extract the images to the project folder and get their real file paths.)');

    // If user specified range or keyword, use readDoc directly
    if (start_anchor !== null || end_anchor !== null || around_keyword !== null) {
        const res = await readDoc(options);
        if (res.success && res.content) {
            res.content += TOOL_HINT;
        }
        return res;
    }

    // Otherwise, check document length first (skip image extraction for the
    // length probe; images are only extracted on the final full-content read)
    const fullContent = await docApi.getDocumentContent();

    if (fullContent.length > MAX_LENGTH_THRESHOLD) {
        return `# Alert:\n\nThe document is too long (${Math.round(fullContent.length / 1000)}K characters, limit is ${Math.round(MAX_LENGTH_THRESHOLD / 1000)}K). \n\nPlease use the \`get_document_map\` tool first to understand the document structure, then call \`read_document\` with specific \`start_anchor\` and \`end_anchor\` or \`around_keyword\` parameters to read the relevant sections.\n\nExample:\n1. Call \`get_document_map\` to see the document overview\n2. Find the section you're interested in\n3. Call \`read_document\` with \`start_anchor="§1"\` and \`end_anchor="§10"\` or \`around_keyword="your keyword"\` to read that section`;
    }

    // Document is not too long, return full content
    // if (include_line_numbers) {
    //     const lines = fullContent.split('\n');
    //     const width = Math.max(4, lines.length.toString().length);
    //     const contentWithLineNumbers = lines.map((line, index) => {
    //         const lineNum = (index + 1).toString().padStart(width, ' ');
    //         return `${lineNum}\t${line}`;
    //     }).join('\n');

    //     return `# Reference:\n\n${contentWithLineNumbers}`;
    // }

    if (!fullContent)
        return 'No content found in the document, use "§0" as anchor to insert content at the beginning of the document.' + TOOL_HINT;

    // Document is not too long, return full content.
    // When include_images is true, extract images to the project folder and
    // replace placeholders with real file paths (extraction is skipped during
    // the length probe above, so this is the only extraction pass).
    if (include_images) {
        const contentWithImages = await docApi.getDocumentContent({ includeImages: true });
        if (contentWithImages) {
            return contentWithImages + TOOL_HINT;
        }
    }

    return fullContent + TOOL_HINT;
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
                "description": "Optional: Starting anchor to read from (e.g. '§5'). Used with end_anchor. Overrides around_keyword.",
                "default": null
            },
            "end_anchor": {
                "type": "string",
                "description": "Optional: Ending anchor to stop reading at (e.g. '§15'). Used with start_anchor.",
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
