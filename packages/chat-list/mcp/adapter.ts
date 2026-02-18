import { ITool } from 'chat-list/types/plugin';
import { MCPTool } from './client';
import { MCPRegistry } from './registry';

/**
 * adaptMCPTool
 * Converts an MCPTool (from the MCP Gateway) into an ITool compatible with
 * the existing Agent framework tool system.
 *
 * The resulting tool has `source: 'mcp'` so handleTools() can route it
 * through the MCPRegistry instead of calling a local func.
 */
export function adaptMCPTool(mcpTool: MCPTool, registry: MCPRegistry): ITool {
    return {
        name: mcpTool.name,
        description: mcpTool.description,
        parameters: mcpTool.inputSchema as any,
        // MCP-specific metadata
        source: 'mcp',
        mcpServerId: mcpTool.serverId,
        // func is a fallback — handleTools() will use registry.callTool() directly
        func: async (args) => {
            const { from, context, message, ...toolArgs } = args as any;
            return registry.callTool(mcpTool.serverId, mcpTool.name, toolArgs);
        },
    };
}

/**
 * adaptMCPTools
 * Batch-converts an array of MCPTools.
 */
export function adaptMCPTools(mcpTools: MCPTool[], registry: MCPRegistry): ITool[] {
    return mcpTools.map((t) => adaptMCPTool(t, registry));
}
