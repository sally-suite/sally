import { ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc';
import { ChatState } from "chat-list/types/plugin";
import { buildChatMessage, buildHtml } from 'chat-list/utils';
import { getTextChunks, clearTextChunks } from '../text-chunk-store';

export const main: ITool['func'] = async ({ replace, context }: { replace?: boolean, context: ChatState }): Promise<any> => {
    const text = getTextChunks();

    if (!text) {
        return "Error: No text chunks found. Please call `append_text_chunk` first.";
    }

    const { platform,appendMsg } = context;
    const position = replace ? 'Replace' : undefined;

    try {
        if (platform == 'office') {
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
    "description": "Insert all accumulated text chunks at the cursor position and clear the chunk store. Call this after all append_text_chunk calls are done for a single insertion operation.",
    "parameters": {
        "type": "object",
        "properties": {
            "replace": {
                "type": "boolean",
                "description": "Whether to replace the currently selected text. If true, the selected text will be replaced; if false or not specified, the text will be inserted at the cursor position."
            }
        },
        "required": []
    },
    func: main
} as unknown as ITool;