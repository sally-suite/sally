/**
 * Built-in Zotero MCP service adapter.
 * Ported from the Python zotero-mcp project (zotero_mcp/__init__.py, cli.py, client.py).
 *
 * Exposes 3 tools:
 *   - zotero_item_metadata
 *   - zotero_item_fulltext
 *   - zotero_search_items
 */
import type { BuiltinMCPService, BuiltinMCPContext, CallToolResult } from '../types';
import { ZOTERO_TOOLS } from './tools';
import {
  createZoteroClient,
  getItem,
  getChildren,
  searchItems,
  getFullText,
  getAttachmentDetails,
  resolveZoteroConfig,
} from './client';
import { formatItem, formatSearchResults } from './formatter';

let instance: BuiltinMCPService | null = null;

export function createZoteroService(): BuiltinMCPService {
  if (instance) return instance;

  instance = {
    id: 'zotero-mcp',
    name: 'Zotero MCP',
    description:
      'Search and retrieve metadata/fulltext from your Zotero library',
    tag: 'Research',
    get tools() {
      return ZOTERO_TOOLS;
    },
    async handleToolCall(name: string, args: any, env?: Record<string, string>, ctx?: BuiltinMCPContext): Promise<CallToolResult> {
      console.log(`[zotero:index] handleToolCall: name="${name}", args=`, JSON.stringify(args), `, env keys=`, env ? Object.keys(env) : 'undefined', `, ctx=`, JSON.stringify(ctx));
      console.log(`[zotero:index]   process.env ZOTERO_*:`, Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith('ZOTERO_'))));
      try {
        const result = await executeTool(name, args, env, ctx);
        console.log(`[zotero:index] handleToolCall: success, result length=${result.length}`);
        return {
          content: [{ type: 'text', text: result }],
        };
      } catch (error: any) {
        console.error(`[zotero:index] handleToolCall: ERROR executing tool '${name}':`, error?.message || 'Unknown error');
        if (error?.stack) {
          console.error(`[zotero:index]   stack:`, error.stack);
        }
        if (error?.response) {
          console.error(`[zotero:index]   response status=${error.response?.status}, data=`, error.response?.data);
        }
        return {
          content: [
            {
              type: 'text',
              text: `Error executing tool '${name}': ${error?.message || 'Unknown error occurred'}`,
            },
          ],
          isError: true,
        };
      }
    },
  };

  return instance;
}

async function executeTool(name: string, args: any, env?: Record<string, string>, ctx?: BuiltinMCPContext): Promise<string> {
  console.log(`[zotero:index] executeTool: name="${name}"`);

  // Resolve per-user config: the account-level Zotero connection saved by the
  // frontend (models/zotero DB) takes precedence over static config.json env.
  // Falls back to config.json env when no user context or no DB config exists.
  const resolved = await resolveZoteroConfig(ctx, env);
  const client = createZoteroClient(resolved.env);
  const collectionKey = resolved.collectionKey || undefined;

  switch (name) {
    case 'zotero_item_metadata': {
      const itemKey: string = args.item_key;
      if (!itemKey) {
        throw new Error('Missing required argument: item_key');
      }
      console.log(`[zotero:index] executeTool: zotero_item_metadata itemKey="${itemKey}"`);
      const item = await getItem(client, itemKey);
      if (!item) {
        console.log(`[zotero:index] executeTool: zotero_item_metadata - no item found for key="${itemKey}"`);
        return `No item found with key: ${itemKey}`;
      }
      return formatItem(item);
    }

    case 'zotero_item_fulltext': {
      const itemKey: string = args.item_key;
      if (!itemKey) {
        throw new Error('Missing required argument: item_key');
      }
      console.log(`[zotero:index] executeTool: zotero_item_fulltext itemKey="${itemKey}"`);
      const item = await getItem(client, itemKey);
      if (!item) {
        console.log(`[zotero:index] executeTool: zotero_item_fulltext - no item found for key="${itemKey}"`);
        return `No item found with key: ${itemKey}`;
      }

      // Fetch full-text content
      console.log(`[zotero:index] executeTool: zotero_item_fulltext - getting attachment details`);
      const attachment = await getAttachmentDetails(client, item);

      // Prepare header with metadata
      const header = formatItem(item);

      let attachmentInfo: string;
      let fullText: string;

      if (attachment) {
        attachmentInfo = `\n## Attachment Information\n- **Key**: \`${attachment.key}\`\n- **Type**: ${attachment.contentType}`;
        console.log(`[zotero:index] executeTool: zotero_item_fulltext - attachment found, key="${attachment.key}", contentType="${attachment.contentType}"`);

        const fullTextData = await getFullText(client, attachment.key, attachment.contentType);
        if (fullTextData && fullTextData.content) {
          const wordCount = fullTextData.content.split(/\s+/).length;
          attachmentInfo += `\n- **Word Count**: ~${wordCount}`;
          fullText = `\n\n## Document Content\n\n${fullTextData.content}`;
          console.log(`[zotero:index] executeTool: zotero_item_fulltext - full text extracted, word count=${wordCount}`);
        } else {
          fullText =
            '\n\n## Document Content\n\n[⚠️ Attachment is available but text extraction is not possible. The document may be scanned as images or have other restrictions that prevent text extraction.]';
          console.log(`[zotero:index] executeTool: zotero_item_fulltext - full text extraction returned no content`);
        }
      } else {
        attachmentInfo =
          '\n\n## Attachment Information\n[❌ No suitable attachment found for full text extraction. This item may not have any attached files or they may not be in a supported format.]';
        fullText = '';
        console.log(`[zotero:index] executeTool: zotero_item_fulltext - no attachment found`);
      }

      return `${header}${attachmentInfo}${fullText}`;
    }

    case 'zotero_search_items': {
      const query: string = args.query;
      if (!query) {
        throw new Error('Missing required argument: query');
      }
      const qmode: string = args.qmode || 'titleCreatorYear';
      const tag: string | undefined = args.tag;
      const limit: number = args.limit || 10;

      console.log(`[zotero:index] executeTool: zotero_search_items query="${query}", qmode="${qmode}", tag="${tag || '(none)'}", limit=${limit}, collection="${collectionKey || '(all)'}"`);
      const results = await searchItems(client, { q: query, qmode, tag, limit, collection: collectionKey });
      console.log(`[zotero:index] executeTool: zotero_search_items - got ${results.length} results`);
      return formatSearchResults(query, results, tag);
    }

    default:
      console.error(`[zotero:index] executeTool: unknown tool name="${name}"`);
      throw new Error(`Unknown tool: ${name}`);
  }
}

export default createZoteroService;