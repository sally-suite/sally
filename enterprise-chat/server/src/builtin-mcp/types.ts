/**
 * Interface definitions for built-in MCP services.
 * These services run in-process within the desk-chat server,
 * without needing stdio subprocesses or HTTP network calls.
 */

export interface MCPServerTool {
  name: string;
  description: string;
  inputSchema: Record<string, any>;
}

export interface CallToolResult {
  content: Array<{ type: string; text: string }>;
  isError?: boolean;
}

export interface BuiltinMCPService {
  id: string;
  name: string;
  description: string;
  tag?: string;
  tools: MCPServerTool[];
  handleToolCall(name: string, args: any, env?: Record<string, string>): Promise<CallToolResult>;
}
