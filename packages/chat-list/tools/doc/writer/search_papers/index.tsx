
import { ChatState, ITool } from 'chat-list/types/plugin';
import api from "@api/index";
import { SearchPaperResult } from 'chat-list/types/search';
import React from 'react';
import { Search } from 'lucide-react';
import i18n from 'chat-list/locales/i18n';
import CardPaperInfo from 'chat-list/components/card-paper-info';

export const func = async ({ keywords, context }: { keywords: string, context: ChatState }) => {
    const { showMessage } = context;

    const results = await api.searchPapers({
        keyword: keywords
    }) as SearchPaperResult[];

    if (!results || results.length === 0) {
        return 'No relevant papers found.';
    }

    showMessage((
        <CardPaperInfo papers={results} icon={Search} content={i18n.t('paper:search_some_papers', { num: results.length })} />
    ), 'assistant', 'card');

    const reply = results.map((item) => {
        return `URL:${item.link}\n\nTITLE:${item.title}\n\nCONTENT:\n${item.snippet}`;
    }).join('\n\n');

    return `I found these relevant papers for you:\n\n${reply}`;
};

export default {
    type: 'function',
    name: 'search_papers',
    description: "Search scholar papers from google scholar",
    parameters: {
        "type": "object",
        "properties": {
            "keywords": {
                "type": "string",
                "description": `Keywords separated by commas,from user input or context.`
            },
        },
        "required": ['keywords']
    },
    func
} as unknown as ITool;

