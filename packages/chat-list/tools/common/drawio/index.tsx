import { ChatState, ITool } from 'chat-list/types/plugin';
import { openUrl } from 'chat-list/utils';
import { generateDrawioUrl } from 'chat-list/utils/drawio';


/**
 * Fetches content from a URL
 */
async function fetchContent(url: string): Promise<string> {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Failed to fetch ${url}: ${response.status} ${response.statusText}`);
    }
    return response.text();
}

/**
 * Determines if the input is a URL
 */
function isUrl(input: string): boolean {
    try {
        new URL(input);
        return true;
    } catch {
        return false;
    }
}

interface DrawioArgs {
    content: string;
    type: 'xml' | 'csv' | 'mermaid';
    lightbox?: boolean;
    dark?: 'auto' | 'true' | 'false';
    context?: ChatState;
}

export const func = async ({ content, type, lightbox = false, dark = 'auto', context }: DrawioArgs) => {
    const { showMessage } = context || {};
    let diagramContent: string;

    // Fetch content if it's a URL
    if (isUrl(content)) {
        diagramContent = await fetchContent(content);
    } else {
        diagramContent = content;
    }

    const darkValue = dark === 'true' ? true : dark === 'false' ? false : 'auto';

    const url = generateDrawioUrl(diagramContent, type, {
        lightbox,
        dark: darkValue === 'auto' ? false : darkValue,
    });



    if (type === 'mermaid') {
        showMessage(`\`\`\`mermaid\n${diagramContent}\n\`\`\``, 'assistant', 'text');
    } else {
        const msg = `🎨 **Draw.io Diagram URL**

Click the link below to open the diagram in draw.io editor:

🔗 [Open in Draw.io](${url})`;

        if (showMessage) {
            showMessage(msg, 'assistant', 'text');
        }
    }

    openUrl(url);
    
    return 'The link to open the diagram in draw.io has been generated and displayed in the chat.';
};

const drawioTool: ITool = {
    type: 'function',
    name: 'open_drawio',
    description: 'Opens the draw.io editor with a diagram from XML content, CSV data, or Mermaid.js syntax. ' +
        'Supports: 1) XML - valid draw.io/mxGraph XML format, ' +
        '2) CSV - tabular data following draw.io\'s CSV import format for org charts and flowcharts, ' +
        '3) Mermaid - Mermaid.js syntax for flowcharts, sequence diagrams, class diagrams, etc. ' +
        'IMPORTANT: Do NOT use double hyphens (--) inside XML comments, as this is invalid XML. ' +
        'Returns a clickable URL that can be opened in the browser.',
    parameters: {
        type: 'object',
        properties: {
            content: {
                type: 'string',
                description: 'The diagram content (XML, CSV, or Mermaid syntax) or a URL pointing to the content. ' +
                    'If a URL is provided, the content will be fetched automatically.',
            },
            type: {
                type: 'string',
                enum: ['xml', 'csv', 'mermaid'],
                description: 'The type of diagram content. Must be one of: xml, csv, mermaid.',
            },
            lightbox: {
                type: 'boolean',
                description: 'Open in lightbox mode (read-only view). Default: false',
            },
            dark: {
                type: 'string',
                enum: ['auto', 'true', 'false'],
                description: 'Dark mode setting. Default: auto',
            },
        },
        required: ['content', 'type'],
    },
    func,
} as unknown as ITool;

export default drawioTool;
