import { ChatState, ITool } from 'chat-list/types/plugin';
import { openUrl } from 'chat-list/utils';

const DRAWIO_BASE_URL = 'https://app.diagrams.net/';

/**
 * Simple deflate raw compression for browser
 * This is a minimal implementation that creates valid deflate raw stream
 */
function deflateRaw(str: string): Uint8Array {
    const encoder = new TextEncoder();
    const data = encoder.encode(str);

    // Create a simple uncompressed deflate block (BFINAL=1, BTYPE=00)
    // This is not true compression but works for draw.io URL generation
    const result: number[] = [];

    // Process data in chunks of 65535 bytes (max for uncompressed block)
    let pos = 0;
    while (pos < data.length) {
        const chunkSize = Math.min(data.length - pos, 65535);
        const isLast = pos + chunkSize >= data.length;

        // Block header: BFINAL (1 bit) + BTYPE (2 bits) = 0b001 for final uncompressed
        result.push(isLast ? 0x01 : 0x00);

        // LEN (16 bits) - length of uncompressed data
        result.push(chunkSize & 0xFF);
        result.push((chunkSize >> 8) & 0xFF);

        // NLEN (16 bits) - one's complement of LEN
        result.push((~chunkSize) & 0xFF);
        result.push(((~chunkSize) >> 8) & 0xFF);

        // Copy uncompressed data
        for (let i = 0; i < chunkSize; i++) {
            result.push(data[pos + i]);
        }

        pos += chunkSize;
    }

    return new Uint8Array(result);
}

/**
 * Compresses data using deflateRaw and encodes as base64
 * This matches the compression used by draw.io tools
 */
function compressData(data: string): string {
    if (!data || data.length === 0) {
        return data;
    }
    const encoded = encodeURIComponent(data);
    const compressed = deflateRaw(encoded);
    // Convert Uint8Array to base64
    const binary = Array.from(compressed)
        .map((byte: number) => String.fromCharCode(byte))
        .join('');
    return btoa(binary);
}

/**
 * Generates a draw.io URL with the #create hash parameter
 */
function generateDrawioUrl(
    data: string,
    type: 'xml' | 'csv' | 'mermaid',
    options: {
        lightbox?: boolean;
        border?: number;
        dark?: boolean | 'auto';
        edit?: string;
    } = {}
): string {
    const {
        lightbox = false,
        border = 10,
        dark = false,
        edit = '_blank',
    } = options;

    const compressedData = compressData(data);

    const createObj = {
        type: type,
        compressed: true,
        data: compressedData,
    };

    const params = new URLSearchParams();

    if (lightbox) {
        params.set('lightbox', '1');
        params.set('edit', '_blank');
        params.set('border', '10');
    } else {
        params.set('grid', '0');
        params.set('pv', '0');
    }

    if (dark === true) {
        params.set('dark', '1');
    }

    params.set('border', border.toString());
    params.set('edit', edit);

    const createHash = '#create=' + encodeURIComponent(JSON.stringify(createObj));
    const paramsStr = params.toString();

    return DRAWIO_BASE_URL + (paramsStr ? '?' + paramsStr : '') + createHash;
}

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

    openUrl(url);

    const msg = `🎨 **Draw.io Diagram URL**

Click the link below to open the diagram in draw.io editor:

🔗 [Open in Draw.io](${url})`;

    if (showMessage) {
        showMessage(msg, 'assistant', 'text');
    }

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
