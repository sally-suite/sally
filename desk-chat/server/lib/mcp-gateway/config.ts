function parseList(value: string | undefined, fallback: string[] = []): string[] {
  if (!value) return fallback;
  return String(value)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export interface McpGatewayConfig {
  mcpAdminToken: string;
  passthroughAuthHeaders: string[];
  disableAutoRegister: boolean;
}

const config: McpGatewayConfig = {
  mcpAdminToken: process.env.MCP_ADMIN_TOKEN || '',
  passthroughAuthHeaders: parseList(process.env.MCP_PASSTHROUGH_AUTH_HEADERS, ['authorization', 'x-api-key', 'apikey'])
    .map((h) => h.toLowerCase()),
  disableAutoRegister: String(process.env.MCP_DISABLE_AUTO_REGISTER).toLowerCase() === 'true',
};

export default config;
