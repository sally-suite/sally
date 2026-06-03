import { ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc';
import { ChatState } from "chat-list/types/plugin";
import { buildChatMessage, buildHtml } from 'chat-list/utils';
import { getTextChunks, clearTextChunks } from '../text-chunk-store';

export const main: ITool['func'] = async ({ replace, context, anchor, style, position: insertPosition }: { replace?: boolean, context: ChatState, anchor?: string, style?: string, position?: 'before' | 'after' }): Promise<any> => {
    const text = getTextChunks();

    if (!text) {
        return "Error: No text chunks found. Please call `append_text_chunk` first.";
    }

    const { platform, appendMsg } = context;
    const position = replace ? 'Replace' : undefined;

    try {

        if (platform == 'office' || platform == 'wps') {
            if (anchor && docApi.executeCommands) {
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
        return 'Text inserted successfully.';
    } catch (e: any) {
        // 替换失败，显示给用户，让用户手动替换
        appendMsg(buildChatMessage(text, 'text', 'assistant'));
        // 返回英文：使用API替换失败，相关内容已经显示给用户，让用户手动替换，
        return `The insertion using the API failed. The relevant content has been displayed to the user for manual replacement.`;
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
    "description": "Insert all accumulated text chunks at the cursor position or before/after a specified anchor point (paragraph or table), then clear the chunk store. Call this after all append_text_chunk calls are done for a single insertion operation.",
    "parameters": {
        "type": "object",
        "properties": {
            "replace": {
                "type": "boolean",
                "description": "Whether to replace the currently selected text. If true, the selected text will be replaced; if false or not specified, the text will be inserted at the cursor position."
            },
            "anchor": {
                "type": "string",
                "description": "Optional: The anchor identifier to insert relative to. For paragraphs: '§1', '§2' (paragraph index + 1). For tables: 'T1', 'T2' (relative to the entire table). If the document is empty or you want to insert at the very beginning, use '§0'. If not provided, text is inserted at current cursor position."
            },
            "position": {
                "type": "string",
                "enum": ["before", "after"],
                "description": "Optional: Where to insert relative to the anchor. 'before' inserts before the anchor (pushing it down), 'after' (default) inserts after it. Only used when anchor is provided."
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