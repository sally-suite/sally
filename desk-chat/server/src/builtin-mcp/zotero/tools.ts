/**
 * Tool definitions for Zotero MCP builtin service.
 * Ported from the Python zotero-mcp project.
 */
import type { MCPServerTool } from '../types';

export const ZOTERO_TOOLS: MCPServerTool[] = [
  {
    name: 'zotero_item_metadata',
    description:
      'Get metadata information about a specific Zotero item, given the item key.',
    inputSchema: {
      type: 'object',
      properties: {
        item_key: {
          type: 'string',
          description: 'The Zotero item key to retrieve metadata for.',
        },
      },
      required: ['item_key'],
    },
  },
  {
    name: 'zotero_item_fulltext',
    description:
      'Get the full text content of a Zotero item, given the item key of a parent item or specific attachment.',
    inputSchema: {
      type: 'object',
      properties: {
        item_key: {
          type: 'string',
          description:
            'The Zotero item key (parent or attachment) to retrieve full text for.',
        },
      },
      required: ['item_key'],
    },
  },
  {
    name: 'zotero_search_items',
    description:
      'Search for items in your Zotero library, given a query string, query mode (titleCreatorYear or everything), and optional tag search (supports boolean searches). Returned results can be looked up with zotero_item_fulltext or zotero_item_metadata.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Search query string.',
        },
        qmode: {
          type: 'string',
          enum: ['titleCreatorYear', 'everything'],
          description: 'Query mode: titleCreatorYear or everything.',
          default: 'titleCreatorYear',
        },
        tag: {
          type: 'string',
          description: 'Optional tag filter (supports boolean searches).',
        },
        limit: {
          type: 'number',
          description: 'Maximum number of results to return.',
          default: 10,
        },
      },
      required: ['query'],
    },
  },
];