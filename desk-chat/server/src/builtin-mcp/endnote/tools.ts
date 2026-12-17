import type { MCPServerTool } from '../types';

export const ENDNOTE_TOOLS: MCPServerTool[] = [
    {
        name: 'endnote_item_metadata',
        description: 'Get metadata for a specific EndNote reference by record id.',
        inputSchema: {
            type: 'object',
            properties: {
                record_id: {
                    type: 'string',
                    description: 'EndNote reference id (integer as string).',
                },
            },
            required: ['record_id'],
        },
    },
    {
        name: 'endnote_item_fulltext',
        description: 'Extract text from the PDF attached to an EndNote reference, when available.',
        inputSchema: {
            type: 'object',
            properties: {
                record_id: {
                    type: 'string',
                    description: 'EndNote reference id (integer as string).',
                },
            },
            required: ['record_id'],
        },
    },
    {
        name: 'endnote_search_items',
        description: 'Search the linked EndNote library by title or author.',
        inputSchema: {
            type: 'object',
            properties: {
                query: {
                    type: 'string',
                    description: 'Search text.',
                },
                limit: {
                    type: 'number',
                    description: 'Maximum results (default 10).',
                    default: 10,
                },
            },
            required: ['query'],
        },
    },
];