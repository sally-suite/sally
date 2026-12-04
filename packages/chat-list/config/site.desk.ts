
const SERVER_URL = window.SERVER_URL && /^https?:\/\//i.test(window.SERVER_URL) ? window.SERVER_URL : '';

export const SHEET_CHAT_SITE = SERVER_URL;

export const MCP_GATEWAY_URL = `${SERVER_URL}/api/mcp-gateway`;

export const SHEET_CHAT_API_KEY = '';

export const SHOW_PRIVATE_STATE = false;


export const PYODIDE_URL = `${SERVER_URL}/lib/pyodide/pyodide.js`
export const FONT_URL = SERVER_URL || "";
export const OFFICIAL_URL = SERVER_URL || "https://www.sally.bot";