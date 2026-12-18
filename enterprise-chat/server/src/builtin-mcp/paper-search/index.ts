/**
 * Built-in Paper Search MCP service adapter.
 * Initializes the searchers from vendor code and wraps them as a BuiltinMCPService.
 */

import path from 'path';
import { TOOLS } from './vendor/mcp/tools';
import { parseToolArgs, ToolName } from './vendor/mcp/schemas';
import { initializeSearchers } from './vendor/mcp/searchers';
import { handleToolCall } from './vendor/mcp/handleToolCall';
import type { BuiltinMCPService, BuiltinMCPContext } from '../types';
import { resolveProjectRootForUser } from '../../service/project-access';
import { PROJECTS_DIR } from '../../constants/paths';

/**
 * Resolve the base directory for paper downloads from the per-call user
 * context. Same trust chain as the file routes: project id + authenticated
 * email → accessible project directory (permission-checked); falls back to
 * the server projects root so downloaded PDFs stay visible in the Files panel.
 */
async function resolveDownloadBase(ctx?: BuiltinMCPContext): Promise<string> {
  if (ctx?.projectId !== undefined && ctx?.projectId !== null && ctx?.email) {
    try {
      return await resolveProjectRootForUser(Number(ctx.projectId), ctx.email);
    } catch (err: any) {
      console.warn(`[paper-search] project root resolution failed for project ${ctx.projectId}: ${err?.message ?? err}`);
    }
  }
  return PROJECTS_DIR;
}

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
    async handleToolCall(name: string, args: any, _env?: Record<string, string>, ctx?: BuiltinMCPContext) {
      const searchers = initializeSearchers();
      try {
        const baseDir = await resolveDownloadBase(ctx);
        const result = await handleToolCall(name as ToolName, args, searchers as any, baseDir);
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