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

/** Per-call context passed from the HTTP layer (may be undefined for legacy callers). */
export interface BuiltinMCPContext {
  /** Authenticated user email (from auth plugin), if available. */
  email?: string;
  /** Current project id, if the caller provides one. */
  projectId?: number;
  /**
   * Per-server auth headers resolved from config + the persisted
   * mcp-auth-headers.json store (what the user typed in the connectors UI).
   * Lets builtin services use user-supplied credentials (e.g. API keys).
   */
  authHeaders?: Record<string, string>;
}

export interface BuiltinMCPService {
  id: string;
  name: string;
  description: string;
  tag?: string;
  tools: MCPServerTool[];
  handleToolCall(
    name: string,
    args: any,
    env?: Record<string, string>,
    ctx?: BuiltinMCPContext
  ): Promise<CallToolResult>;
}
