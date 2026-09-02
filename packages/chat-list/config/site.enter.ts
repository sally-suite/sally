
// window.SERVER_URL is substituted at package time by the OnlyOffice add-in
// download endpoint (enterprise-chat/server/src/routes/onlyoffice-addin.ts).
// - Online:  replaced with the absolute site URL, e.g. https://example.com
// - Same-origin deployment / local test: replaced with '' so requests use
//   relative paths and hit the host serving the plugin.

const SERVER_URL = window.SERVER_URL && /^https?:\/\//i.test(window.SERVER_URL) ? window.SERVER_URL : '';

export const SHEET_CHAT_SITE = SERVER_URL;

export const MCP_GATEWAY_URL = `${SERVER_URL}/api/mcp-gateway`;

export const SHEET_CHAT_API_KEY = '';

export const SHOW_PRIVATE_STATE = false;


export const PYODIDE_URL = `${SERVER_URL}/lib/pyodide/pyodide.js`
export const FONT_URL = SERVER_URL || "";
export const OFFICIAL_URL = SERVER_URL || "https://www.sally.bot";