import path from 'path';

/**
 * Central data directory for the self-hosted server.
 * On desktop this was `os.homedir()/.Sally`; on the server it is a
 * configurable volume (default `./data`, mounted as `/app/data` in Docker).
 */
export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));

export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
export const PROJECTS_DIR = path.join(DATA_DIR, 'projects');
export const SKILLS_DIR = path.join(DATA_DIR, 'skills');
export const MEMORIES_DIR = path.join(DATA_DIR, 'memories');
export const MCP_CONFIG_DIR = path.join(DATA_DIR, 'config');
export const MCP_CONFIG_PATH = path.join(MCP_CONFIG_DIR, 'mcp.json');
export const MCP_USER_SERVERS_PATH = path.join(DATA_DIR, 'mcp-user-servers.json');
export const MCP_AUTH_HEADERS_PATH = path.join(DATA_DIR, 'mcp-auth-headers.json');

/** Read-only Workbuddy-style MCP connector catalog (icons + mcp.json). */
export const CONNECTORS_MARKETPLACE_DIR = path.join(DATA_DIR, 'connectors-marketplace');
/** Per-user marketplace enable/credentials under `users/<base64url(email)>/`. */
export const MARKETPLACE_STATE_DIR = path.join(DATA_DIR, 'mcp-marketplace-state');
