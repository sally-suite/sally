
export const SHEET_CHAT_SITE = window.SERVER_URL!='{SERVER_URL}'
  ? window.SERVER_URL  // Online Setting
  : 'http://localhost:3000';  // Test Setting

export const MCP_GATEWAY_URL = window.SERVER_URL!='{SERVER_URL}'
  ? window.SERVER_URL+'/api/mcp-gateway'  // Online Setting
  : 'http://localhost:3000/api/mcp-gateway';  // Test Setting

export const SHEET_CHAT_API_KEY = '';

export const SHOW_PRIVATE_STATE = false;