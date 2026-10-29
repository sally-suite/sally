import { ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc';
import { ChatState } from "chat-list/types/plugin";
import { buildChatMessage, buildHtml } from 'chat-list/utils';
import { getTextChunks, clearTextChunks } from '../text-chunk-store';
import CardInsertText from 'chat-list/components/card-insert-text';
import React from 'react';
import { DOC_TOOL_ANCHOR_DESC, DOC_TOOL_EMPTY_DOC_ANCHOR_DESC } from 'chat-list/config/doc-anchor-prompt';

export const main: ITool['func'] = async ({ replace, context, anchor, style, position: insertPosition }: { replace?: boolean, context: ChatState, anchor?: string, style?: string, position?: 'before' | 'after' }): Promise<any> => {
    const text = getTextChunks();

    if (!text) {
        return "Error: No text chunks found. Please call `append_text_chunk` first.";
    }

    const { platform, appendMsg } = context;
    const position = replace ? 'Replace' : undefined;

    try {
        console.log(platform, anchor, style, insertPosition, position);
        if (platform == 'office' || platform == 'wps' || platform == 'only') {
            if (anchor && docApi.executeCommands) {
                console.log(text);
                const result = await docApi.executeCommands([{
                    action: 'insert_element',
                    anchor: anchor,
                    style: style || 'P',
                    text: text,
                    position: insertPosition || 'after',
                }]);
                if (result.success) {
                    clearTextChunks();
                }
                return result;
            }
            await docApi.insertText(text, { type: 'text', position });
        } else if (platform == 'google') {
            const html = await buildHtml(text, true);
            await docApi.insertText(html, { text, type: 'html', position });
        } else {
            await docApi.insertText(text, { type: 'text', position });
        }

        // Clear chunks after successful insertion
        clearTextChunks();
        return 'Text inserted successfully. If you need better formatting or layout, use `apply_style` to style the inserted content.';
    } catch (e: any) {
        // Insertion failed, show the card for user to manually insert or style
        appendMsg(buildChatMessage(
            <CardInsertText
                text={text}
                anchor={anchor}
                style={style}
                position={insertPosition}
                replace={replace}
            />,
            'card'
        ));
        return `Automatic insertion failed. The content has been shown in the card above — you can click **Insert** to retry, or click **Layout** to configure styles before inserting.`;
    }
};

export default {
    "name": "commit_text_insert",
    formatDisplayName: (args: any) => {
        const { anchor, position = 'after', replace } = args;

        if (replace) {
            return `Commit & Replace selection`;
        }
        if (anchor) {
            return `Commit & Insert ${position} [${anchor}](${anchor})`;
        }
        return `Commit & Insert at cursor`;
    },
    "description": "Insert all accumulated text chunks at the cursor position or before/after a specified anchor point (paragraph or table), then clear the chunk store. Call this after all append_text_chunk calls are done for a single insertion operation. " + DOC_TOOL_EMPTY_DOC_ANCHOR_DESC,
    "parameters": {
        "type": "object",
        "properties": {
            "replace": {
                "type": "boolean",
                "description": "Whether to replace the currently selected text. If true, the selected text will be replaced; if false or not specified, the text will be inserted at the cursor position."
            },
            "anchor": {
                "type": "string",
                "description": `${DOC_TOOL_ANCHOR_DESC} ${DOC_TOOL_EMPTY_DOC_ANCHOR_DESC}`
            },
            "position": {
                "type": "string",
                "enum": ["before", "after"],
                "description": "Optional: Where to insert relative to the anchor. 'before' inserts before the anchor (pushing it down), 'after' (default) inserts after it. Only used when anchor is provided. For anchor \"§0\" (empty document start), both values insert at the beginning."
            },
            "style": {
                "type": "string",
                "description": "Optional: The style to apply to the inserted text, e.g., 'H1', 'H2', 'H3', 'P' (paragraph), 'Title', etc. Default is ''."
            }
        },
        "required": []
    },
    func: main
} as unknown as ITool;