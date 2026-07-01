import { ChatState, ITool } from 'chat-list/types/plugin';
import { getProjectFileService } from 'chat-list/service/file';
import React from 'react';
import { buildChatMessage } from 'chat-list/utils';
import CardMarkdownToWord from 'chat-list/components/card-markdown-to-word';

export const func = async ({ path: filePath, context }: { path: string, context: ChatState }) => {
    const { appendMsg } = context;

    // Validate file path
    if (!filePath || !filePath.trim()) {
        return 'Error: file path is required. Please provide a valid Markdown file path in the project.';
    }

    const fs = getProjectFileService();
    if (!fs) {
        return 'No project selected. Please select a project first.';
    }

    // Check if file exists and is not a directory
    const meta = await fs.stat(filePath);
    if (!meta || meta.isDirectory) {
        return `File not found: ${filePath}. Make sure the file exists in the project files list.`;
    }

    // Read file content
    const buffer = await fs.readBinary(filePath);
    if (!buffer) {
        return `Failed to read file: ${filePath}`;
    }

    // Decode as UTF-8 text
    const content = new TextDecoder('utf-8').decode(buffer);

    // Extract file name from path
    const fileName = filePath.split('/').pop() || filePath;

    // Show card in chat
    appendMsg(buildChatMessage(
        <CardMarkdownToWord
            filePath={filePath}
            fileName={fileName}
            content={content}
        />,
        'card',
        'assistant',
        undefined,
        [],
        `I've prepared the file "${fileName}" for Word conversion. Please configure the style and click "Export" to save the .docx file to the project directory.`
    ));

    return `The card for converting "${fileName}" to Word has been shown. Let the user configure the style and click export.`;
};

export default {
    type: 'function',
    name: 'markdown_to_word',
    description: `Convert a Markdown file from the project to a Word (.docx) file saved in the project directory.

Use this tool when the user wants to:
- Convert a Markdown document to Word format
- Export a .md file as .docx
- Save a formatted Word document from Markdown

The tool will show a card where the user can configure Word styles (font, numbering, etc.) and click to export. The resulting .docx file will be saved in the same directory as the source Markdown file.`,
    parameters: {
        type: 'object',
        properties: {
            path: {
                type: 'string',
                description: 'The file path of the Markdown file in the project (e.g. /docs/readme.md). This must be a file path from the project files list.'
            }
        },
        required: ['path']
    },
    func
} as unknown as ITool;