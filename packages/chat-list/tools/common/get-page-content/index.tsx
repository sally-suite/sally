
import { ChatState, ITool } from 'chat-list/types/plugin';
import api from "@api/index";

export const func = async ({ urls, context }: { urls: string[], context: ChatState }) => {

    const ps = urls.map((url) => {
        return api.getPageContent({ url });
    })

    const results = await Promise.all(ps) as { title: string, content: string }[];
    const content = results.map(({ title, content }) => {
        return `## ${title}\n\n${content}`;
    })
    return content.join('\n\n');
};

export default {
    type: 'function',
    name: 'get_page_content',
    description: "Read page content from a URL array and summarize it. Useful for gathering information from web pages.",
    parameters: {
        "type": "object",
        "properties": {
            "urls": {
                type: "array",
                items: {
                    type: "string",
                    description: "The URL of the web page to read content from."
                },
                description: "A list of URLs to read content from, maximum 3 URLs."
            }
        },
        "required": ['urls']
    },
    func
} as unknown as ITool;

