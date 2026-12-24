
import { ChatState, ITool } from 'chat-list/types/plugin';
import api from "@api/index";
import { ImageSearchResult, SearchResult } from 'chat-list/types/search';
import { buildChatMessage } from 'chat-list/utils';

type SearchType = 'web_page' | 'image' | 'news';

export const func = async ({ type, keywords, page = 1, pageSize = 10, context }: { type: SearchType, keywords: string, page?: number, pageSize?: number, context: ChatState }) => {
    const { appendMsg } = context;
    if (type == 'web_page') {
        const results = await api.search({
            keyword: keywords,
            page,
            pageSize
        }) as SearchResult[];
        const targets = results.filter(p => p.content || p.snippet);
        if (targets.length == 0) {
            return 'Search result is empty';
        }
        // const msg = buildChatMessage(<CardSearch results={targets} />, 'card', 'assistant');
        // appendMsg(msg);
        const reply = targets.map((item) => {
            return `TITLE:[${item.title}](${item.url})\n\nSNIPPET:\n${item.content || item.snippet}`;
        }).join('\n\n');

        return `# SEARCH RESULT:\n\n${reply}\n\n`;
    } else if (type == 'news') {
        const results = await api.search({
            type: 2,
            keyword: keywords,
            page,
            pageSize
        }) as SearchResult[];
        const targets = results.filter(p => p.content || p.snippet || p.title);
        if (targets.length == 0) {
            return 'Search result is empty';
        }
        // const msg = buildChatMessage(<CardSearch results={targets} />, 'card', 'assistant');
        // appendMsg(msg);
        const reply = targets.map((item, i) => {
            return `${i + 1}. TITLE: [${item.title}](${item.url})\n\nSNIPPET:\n\n${item.content || item.snippet || item.title}`;
        }).join('\n\n');

        return `# SEARCH NEWS RESULT:\n\n${reply}\n\n`;
    } else if (type == 'image') {
        const results = await api.searchImages({
            keyword: keywords,
            num: pageSize
        }) as ImageSearchResult[];

        const targets = results.filter(p => p.imageUrl);
        if (targets.length == 0) {
            return 'Search result is empty';
        }
        const content = results.map(({ title, imageUrl }) => {
            return `![${title}](${imageUrl})`;
        }).join('\n\n');

        const msg = buildChatMessage(content, 'text', 'assistant');
        appendMsg(msg);

        return `${content}\n\nThe pictures has been shown to the user. You don't have to return it, Use the link in conversation or tell the user to select the picture aboved to insert into the document.`;
    }

};

export default {
    type: 'function',
    name: 'search',
    formatDisplayName: (args: any) => {
        const { type, keywords } = args;
        const map = {
            'web_page': 'Search Web',
            'image': 'Search Images',
            'news': 'Search News',
        } as Record<string, string>;

        const typeLabel = map[type] ?? 'Search';

        const preview = keywords //? ` "${keywords.slice(0, 15)}${keywords.length > 15 ? '...' : ''}"` : '';

        return `${typeLabel} ${preview}`;
    },
    description: "Perform web search and return a list of pages, news or images with titles, URLs, and snippets. Use this first to find relevant pages. Then select specific URLs from the results to pass to get_page_content for detailed reading.",
    parameters: {
        "type": "object",
        "properties": {
            "type": {
                "type": "string",
                "description": `Keywords separated by commas`,
                "enum": ["web_page", "image", "news"]
            },
            "page": {
                "type": "integer",
                "description": `Page number of the document, default is 1`
            },
            "pageSize": {
                "type": "integer",
                "description": `Page size of the document, default is 10`
            },
            "keywords": {
                "type": "string",
                "description": `Keywords separated by commas`
            },
        },
        "required": ['type', 'keywords']
    },
    func
} as unknown as ITool;

