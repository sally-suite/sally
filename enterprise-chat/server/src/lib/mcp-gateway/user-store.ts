import { getManager } from './manager';
import type { ServerConfig } from './manager';
import * as mcpStore from '../../service/mcp-store';
import type { UserMCPServerConfig } from '../../service/mcp-store';

export type { UserMCPServerConfig } from '../../service/mcp-store';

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
 * Get persisted auth headers for a server (builtin or user).
 */
export async function getServerAuthHeaders(serverId: string): Promise<Record<string, string>> {
    return mcpStore.getAuthHeaders(serverId);
}

/**
 * Set persisted auth headers for a server (builtin or user).
 */
export async function setServerAuthHeaders(serverId: string, headers: Record<string, string>): Promise<void> {
    return mcpStore.setAuthHeaders(serverId, headers);
}

/**
 * Auth headers are now persisted as part of the server config row in the
 * database, so no separate initialisation is required.
 */
export async function initBuiltinServerAuthHeaders(): Promise<void> {
    // no-op — auth headers live in the mcp_servers table.
}

/**
 * Load all user MCP server configs from the database.
 */
export async function loadUserServers(): Promise<UserMCPServerConfig[]> {
    return mcpStore.loadUserServers();
}

/**
 * Add a new user MCP server config.
 * Returns the created server config with generated id and createdAt.
 * Also registers the server with MCPServerManager so it can be used via Gateway.
 */
export async function addUserServer(
    config: Omit<UserMCPServerConfig, 'id' | 'createdAt'>
): Promise<UserMCPServerConfig> {
    const id = `user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const server: UserMCPServerConfig = {
        ...config,
        id,
        createdAt: Date.now(),
    };
    await mcpStore.upsertServer(toManagerServerConfig(server), 'user');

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
    const updated = await mcpStore.updateUserServer(serverId, updates);
    if (!updated) return null;

    // Re-register with MCPServerManager to pick up changes (e.g. auth headers)
    registerWithManager(updated);

    return updated;
}

/**
 * Remove a user MCP server config by id.
 * Also unregisters from MCPServerManager.
 */
export async function removeUserServer(serverId: string): Promise<boolean> {
    const removed = await mcpStore.removeServer(serverId);
    if (!removed) return false;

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
        const servers = await mcpStore.loadUserServers();
        for (const us of servers) {
            registerWithManager(us);
        }
        console.log(`[user-store] Synced ${servers.length} user server(s) to MCPServerManager`);
    } catch (err: any) {
        console.warn('[user-store] Failed to sync user servers to manager:', err.message);
    }
}
