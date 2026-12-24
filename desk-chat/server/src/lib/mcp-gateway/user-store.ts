import os from 'os';
import path from 'path';
import fs from 'fs/promises';
import { getManager } from './manager';
import type { ServerConfig } from './manager';

const APP_DIR = path.join(os.homedir(), '.Sally');
const MCP_CONFIG_PATH = path.join(APP_DIR, 'config', 'mcp.json');

/**
 * Load the MCP server config from the Sally user directory (~/.Sally/config/mcp.json).
 */
async function loadMCPConfig(): Promise<{ servers: any[] }> {
  try {
    await fs.access(MCP_CONFIG_PATH);
    const raw = await fs.readFile(MCP_CONFIG_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.servers)) {
      return parsed;
    }
    console.warn(`[user-store] Invalid mcp.json format at ${MCP_CONFIG_PATH}; expected { servers: [] }`);
  } catch (err: any) {
    if (err.code === 'ENOENT') {
      console.warn(`[user-store] MCP config not found at ${MCP_CONFIG_PATH}`);
    } else {
      console.warn(`[user-store] Failed to read MCP config from ${MCP_CONFIG_PATH}: ${err.message}`);
    }
  }
  return { servers: [] };
}
const USER_SERVERS_FILE = path.join(APP_DIR, 'mcp-user-servers.json');

export interface UserMCPServerConfig {
    id: string;
    name: string;
    description?: string;
    tag?: string;
    locale?: string | null;
    url: string;
    createdAt: number;
    /** Whether this server requires authentication (API key / token) */
    authRequired?: boolean;
    /** URL where users can obtain the API key / token */
    authWebsite?: string;
    /** Auth headers (e.g. API key) stored as key-value pairs */
    authHeaders?: Record<string, string>;
}

/**
 * Builtin server auth headers storage file (~/.Sally/mcp-auth-headers.json).
 * This file stores auth headers for ALL servers (both builtin and user-added),
 * so that auth configuration persists across restarts.
 */
const AUTH_HEADERS_FILE = path.join(APP_DIR, 'mcp-auth-headers.json');

interface AuthHeadersStore {
    [serverId: string]: Record<string, string>;
}

async function loadAuthHeaders(): Promise<AuthHeadersStore> {
    try {
        await ensureDir();
        const raw = await fs.readFile(AUTH_HEADERS_FILE, 'utf-8');
        return JSON.parse(raw);
    } catch {
        return {};
    }
}

// Simple file lock to prevent concurrent writes
let writeLock: Promise<void> = Promise.resolve();

async function saveAuthHeaders(store: AuthHeadersStore): Promise<void> {
    await ensureDir();
    // Use a lock to serialize concurrent writes
    writeLock = writeLock.then(async () => {
        const tmpFile = AUTH_HEADERS_FILE + '.tmp';
        await fs.writeFile(tmpFile, JSON.stringify(store, null, 2), 'utf-8');
        await fs.rename(tmpFile, AUTH_HEADERS_FILE);
    });
    await writeLock;
}

/**
 * Get persisted auth headers for a server (builtin or user).
 */
export async function getServerAuthHeaders(serverId: string): Promise<Record<string, string>> {
    const store = await loadAuthHeaders();
    return store[serverId] || {};
}

/**
 * Set persisted auth headers for a server (builtin or user).
 */
export async function setServerAuthHeaders(serverId: string, headers: Record<string, string>): Promise<void> {
    const store = await loadAuthHeaders();
    if (!headers || Object.keys(headers).length === 0) {
        delete store[serverId];
    } else {
        store[serverId] = { ...headers };
    }
    await saveAuthHeaders(store);
}

/**
 * Initialize builtin server auth headers from config into the auth headers store.
 * This ensures builtin servers that have auth configured via envHeaders or headers
 * in the config file are persisted, so the frontend can read them back.
 */
export async function initBuiltinServerAuthHeaders(): Promise<void> {
    const { servers } = await loadMCPConfig();
    if (!Array.isArray(servers)) return;

    const store = await loadAuthHeaders();
    let changed = false;

    for (const s of servers) {
        const serverId = s.id;
        if (!serverId) continue;

        // If this builtin server already has auth headers in the store, skip
        if (store[serverId] && Object.keys(store[serverId]).length > 0) continue;

        // Resolve auth headers from config
        const headers: Record<string, string> = { ...(s.auth?.headers || {}) };
        const envHeaders = s.auth?.envHeaders || {};
        for (const [headerName, envName] of Object.entries(envHeaders)) {
            if (!envName) continue;
            const value = process.env[String(envName)];
            if (value) headers[headerName] = value;
        }

        if (Object.keys(headers).length > 0) {
            store[serverId] = headers;
            changed = true;
        }
    }

    if (changed) {
        await saveAuthHeaders(store);
    }
}

async function ensureDir(): Promise<void> {
    await fs.mkdir(APP_DIR, { recursive: true });
}

/**
 * Load all user MCP server configs from ~/.Sally/mcp-user-servers.json
 */
export async function loadUserServers(): Promise<UserMCPServerConfig[]> {
    try {
        await ensureDir();
        const raw = await fs.readFile(USER_SERVERS_FILE, 'utf-8');
        return JSON.parse(raw);
    } catch {
        return [];
    }
}

/**
 * Save all user MCP server configs to ~/.Sally/mcp-user-servers.json
 */
export async function saveUserServers(servers: UserMCPServerConfig[]): Promise<void> {
    await ensureDir();
    // Atomic write: write to temp file first, then rename
    const tmpFile = USER_SERVERS_FILE + '.tmp';
    await fs.writeFile(tmpFile, JSON.stringify(servers, null, 2), 'utf-8');
    await fs.rename(tmpFile, USER_SERVERS_FILE);
}

/**
 * Convert a UserMCPServerConfig to a ServerConfig for MCPServerManager.
 */
function toManagerServerConfig(us: UserMCPServerConfig): ServerConfig {
    return {
        id: us.id,
        name: us.name,
        description: us.description,
        tag: us.tag || 'default',
        type: 'streamable-http',
        url: us.url,
        authRequired: us.authRequired,
        authWebsite: us.authWebsite,
        auth: us.authHeaders ? { headers: us.authHeaders } : undefined,
        autoStart: true,
        enabled: true,
    };
}

/**
 * Register a user server with MCPServerManager.
 */
function registerWithManager(us: UserMCPServerConfig): void {
    try {
        const manager = getManager();
        const serverConfig = toManagerServerConfig(us);
        manager.registerOrUpdate(serverConfig).catch((err) => {
            console.warn(`[user-store] Failed to register user server "${us.id}" with manager:`, err.message);
        });
    } catch (err: any) {
        console.warn(`[user-store] Failed to register user server "${us.id}" with manager:`, err.message);
    }
}

/**
 * Unregister a user server from MCPServerManager.
 */
function unregisterFromManager(serverId: string): void {
    try {
        const manager = getManager();
        manager.unregister(serverId);
    } catch (err: any) {
        // Server may not be registered, that's fine
        console.warn(`[user-store] Failed to unregister user server "${serverId}" from manager:`, err.message);
    }
}

/**
 * Add a new user MCP server config.
 * Returns the created server config with generated id and createdAt.
 * Also registers the server with MCPServerManager so it can be used via Gateway.
 */
export async function addUserServer(
    config: Omit<UserMCPServerConfig, 'id' | 'createdAt'>
): Promise<UserMCPServerConfig> {
    const servers = await loadUserServers();
    const id = `user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const server: UserMCPServerConfig = {
        ...config,
        id,
        createdAt: Date.now(),
    };
    servers.push(server);
    await saveUserServers(servers);

    // Register with MCPServerManager so Gateway can route requests to it
    registerWithManager(server);

    return server;
}

/**
 * Update an existing user MCP server config by id.
 * Only the provided fields will be updated.
 * Also syncs the update to MCPServerManager.
 */
export async function updateUserServer(
    serverId: string,
    updates: Partial<Omit<UserMCPServerConfig, 'id' | 'createdAt'>>
): Promise<UserMCPServerConfig | null> {
    const servers = await loadUserServers();
    const index = servers.findIndex((s) => s.id === serverId);
    if (index === -1) return null;

    servers[index] = { ...servers[index], ...updates };
    await saveUserServers(servers);

    // Re-register with MCPServerManager to pick up changes (e.g. auth headers)
    registerWithManager(servers[index]);

    return servers[index];
}

/**
 * Remove a user MCP server config by id.
 * Also unregisters from MCPServerManager.
 */
export async function removeUserServer(serverId: string): Promise<boolean> {
    const servers = await loadUserServers();
    const index = servers.findIndex((s) => s.id === serverId);
    if (index === -1) return false;

    servers.splice(index, 1);
    await saveUserServers(servers);

    // Unregister from MCPServerManager
    unregisterFromManager(serverId);

    return true;
}

/**
 * Register all user servers with MCPServerManager.
 * Called during server startup to sync persisted user servers into the manager.
 */
export async function syncUserServersToManager(): Promise<void> {
    try {
        const servers = await loadUserServers();
        for (const us of servers) {
            registerWithManager(us);
        }
        console.log(`[user-store] Synced ${servers.length} user server(s) to MCPServerManager`);
    } catch (err: any) {
        console.warn('[user-store] Failed to sync user servers to manager:', err.message);
    }
}
