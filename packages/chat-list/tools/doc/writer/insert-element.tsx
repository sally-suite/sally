import { ChatState, ITool } from "chat-list/types/plugin";
import docApi from '@api/doc';
import { ArrowDown } from 'lucide-react';
import { buildHtml, sanitizeText } from 'chat-list/utils';
import React from "react";

export const func = async ({ operations, context }: { operations: { anchor: string; style: string; text: string; position?: 'before' | 'after' }[], context: ChatState }) => {
    if (!docApi.executeCommands) {
        return { success: false, message: 'executeCommands API is not available on this platform' };
    }
    const { platform } = context;
    let opts = operations;
    if (platform == 'google') {
        opts = await Promise.all(operations.map(async (op: any) => {
            const newText = await buildHtml(sanitizeText(op.text));
            return { ...op, text: newText };
        }));
    } else {
        opts = operations.map(op => ({
            ...op,
            text: sanitizeText(op.text)
        }))
    }
    const commands = opts.map((op: any) => ({
        action: 'insert_element' as const,
        anchor: op.anchor,
        style: op.style,
        text: op.text,
        position: op.position || 'after',
    }));

    const result = await docApi.executeCommands(commands);
    if (result.success) {
        result.message = (result.message || '') + '\n\nIMPORTANT: The document anchors have changed. You MUST call read_document or get_document_map to refresh the anchors before the next insertion or any other operation.';
    }
    return result;
};

export default {
    type: 'function',
    name: 'insert_element',
    displayName: "Edit Document",
    formatDisplayName: (args: any) => {
        const { operations } = args;
        if (!operations || operations.length === 0) return `Insert Element`;

        const { position = 'after', anchor } = operations[0];
  
        return `Insert content ${position} [${anchor}](${anchor})`;
    },
    icon: ArrowDown,
    description: 'Insert rich Markdown content before or after a paragraph or table. Supports multiple paragraphs, tables, images (remote URLs like https://xxx.png), formulas (LaTeX), Mermaid diagrams, and ECharts. Use position "before" to insert content before the anchor (pushing the anchor element down), or "after" (default) to insert after it. IMPORTANT: Perform ONLY ONE insert operation per call. Each insertion changes document anchors, so you must call read_document or get_document_map to refresh the anchors before the next insertion.',
    parameters: {
        type: 'object',
        properties: {
            operations: {
                type: 'array',
                description: 'A list containing EXACTLY ONE insert operation. Do NOT include multiple operations in one call because each insertion changes document anchors, making subsequent operations in the same batch inaccurate. Always refresh anchors (read_document) after each call.',
                items: {
                    type: 'object',
                    properties: {
                        anchor: {
                            type: 'string',
                            description: 'The anchor identifier to insert relative to. For paragraphs: "§1", "§2" (paragraph index + 1). For tables: "T1", "T2" (insert relative to the entire table, NOT a specific row). If the document is empty or you want to insert at the very beginning, use "§0". Use read_document or get_document_map to find anchors.'
                        },
                        position: {
                            type: 'string',
                            enum: ['before', 'after'],
                            description: 'Where to insert content relative to the anchor. "before" inserts before the anchor (pushing the anchor element down). "after" (default) inserts after the anchor. For §0 (document start), both values insert at the beginning.'
                        },
                        style: {
                            type: 'string',
                            description: 'The style to apply to the inserted text, e.g., "H1", "H2", "H3", "P" (paragraph), "Title", etc.'
                        },
                        text: {
                            type: 'string',
                            description: 'The content to insert. Supports full Rich Markdown syntax, including paragraphs, lists, tables, images (remote URLs like https://xxx.png), bold/italic text, code blocks, LaTeX formulas, Mermaid diagrams, and ECharts. You can combine multiple content types in a single string.'
                        }
                    },
                    required: ['anchor', 'style', 'text']
                }
            }
        },
        required: ['operations']
    },
    func
} as unknown as ITool;
