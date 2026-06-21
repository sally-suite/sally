/**
 * Built-in Paper Search MCP service adapter.
 * Initializes the searchers from vendor code and wraps them as a BuiltinMCPService.
 */

import { TOOLS } from './vendor/mcp/tools';
import { parseToolArgs, ToolName } from './vendor/mcp/schemas';
import { initializeSearchers } from './vendor/mcp/searchers';
import { handleToolCall } from './vendor/mcp/handleToolCall';
import type { BuiltinMCPService } from '../types';

let instance: BuiltinMCPService | null = null;

export function createPaperSearchService(): BuiltinMCPService {
  if (instance) return instance;

  instance = {
    id: 'paper-search-mcp',
    name: 'Paper Search MCP',
    description: 'Research Paper Search & Download (arXiv / PubMed / Semantic Scholar, etc.)',
    tag: 'Research',
    get tools() {
      return TOOLS.map((t) => ({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema,
      }));
    },
    async handleToolCall(name: string, args: any) {
      const searchers = initializeSearchers();
      try {
        const result = await handleToolCall(name as ToolName, args, searchers as any);
        return {
          content: [
            {
              type: 'text',
              text:
                typeof result === 'string'
                  ? result
                  : result?.content?.[0]?.text || JSON.stringify(result),
            },
          ],
        };
      } catch (error: any) {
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

export default createPaperSearchService;