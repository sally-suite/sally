export const SHEET_CHAT_SITE = process.env.NODE_ENV === 'production'
  ? ''  // Online Setting
  : 'http://localhost:3000';  // Test Setting

export const MCP_GATEWAY_URL = process.env.NODE_ENV === 'production'
  ? '/api/mcp-gateway'  // Online Setting
  : 'http://localhost:3000/api/mcp-gateway';  // Test Setting

export const SHEET_CHAT_API_KEY = '';

export const SHOW_PRIVATE_STATE = false;

export const PYODIDE_URL = `/lib/pyodide/pyodide.js`
export const FONT_URL =  "";
export const OFFICIAL_URL = "https://www.sally.bot";