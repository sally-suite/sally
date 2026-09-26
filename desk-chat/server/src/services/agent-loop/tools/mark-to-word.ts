/**
 * markdown_to_word: server-side port of the frontend mark-to-word tool.
 * Reads the Markdown file from the workspace/project directory, then pushes
 * a 'ui.card' event so the browser renders the conversion card. The actual
 * .docx export still happens in the browser (user configures styles first).
 * @module services/agent-loop/tools/mark-to-word
 */

import fs from 'fs/promises';
import { registerTool } from '../registry';
import { validatePathSafe } from './fs';
import type { ToolUi } from '../types';

registerTool({
  definition: {
    name: 'markdown_to_word',
    description: `Convert a Markdown file to a Word (.docx) document via an interactive card.

Use this tool when the user wants to:
- Convert a Markdown document to Word format
- Export a .md file as .docx
- Save a formatted Word document from Markdown

The tool shows a card in the chat where the user configures Word styles (font, numbering, etc.) and clicks Export; the .docx file is saved next to the source Markdown file.`,
    parameters: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'File path of the Markdown file (absolute under the workspace or project directory, or relative).',
        },
      },
      required: ['path'],
    },
  },
  mode: 'server',
  execute: async (args, signal, ui?: ToolUi) => {
    void signal;
    const relPath = String(args.path ?? '');
    if (!relPath || !relPath.trim()) {
      return 'Error: file path is required. Please provide a valid Markdown file path.';
    }

    let absolutePath: string;
    try {
      absolutePath = validatePathSafe(relPath);
    } catch {
      return `Error: invalid path "${relPath}"`;
    }

    let stat;
    try {
      stat = await fs.stat(absolutePath);
    } catch {
      return `File not found: ${relPath}`;
    }
    if (stat.isDirectory()) return `"${relPath}" is a directory.`;

    let content: string;
    try {
      content = await fs.readFile(absolutePath, 'utf-8');
    } catch (error: any) {
      return `Failed to read file: ${error?.message ?? error}`;
    }

    const fileName = relPath.split('/').pop() || relPath;
    if (!ui) {
      return 'Error: card rendering is unavailable in this run.';
    }
    ui.showCard('markdown_to_word', { filePath: relPath, fileName, content },
      `I've prepared the file "${fileName}" for Word conversion. Please configure the style and click "Export" to save the .docx file.`);
    return `The card for converting "${fileName}" to Word has been shown. Let the user configure the style and click export.`;
  },
});