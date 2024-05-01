
import { ChatState, ITool } from 'chat-list/types/plugin';
import api from "@api/index";
import { ImageSearchResult } from 'chat-list/types/search';
import { buildChatMessage } from 'chat-list/utils';

export const func = async ({ input, num = 5, context }: { input: string, num: number, context: ChatState }) => {
    const { appendMsg } = context;
    const results = await api.searchImages({
        keyword: input,
        num
    }) as ImageSearchResult[];

    const targets = results.filter(p => p.imageUrl);
    if (targets.length == 0) {
        return 'Search result is empty'
    }
    const content = results.map(({ title, imageUrl }) => {
        return `![${title}](${imageUrl})`;
    }).join('\n\n');

    const msg = buildChatMessage(content, 'text', 'assistant');
    appendMsg(msg);

    return `Task completed, Tell the user to select the picture aboved to insert into the document.`
}

export default {
    type: 'function',
    name: 'search_images',
    description: "Search image by google",
    parameters: {
        "type": "object",
        "properties": {
            "input": {
                "type": "string",
                "description": `keywords`
            },
            "num": {
                "type": "number",
                "description": `Image number`
            },
        },
        "required": ['input']
    },
    func
} as unknown as ITool;

