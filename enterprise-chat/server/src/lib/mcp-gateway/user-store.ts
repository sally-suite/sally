import { getManager } from './manager';
import type { ServerConfig } from './manager';
import * as mcpStore from '../../service/mcp-store';
import type { UserMCPServerConfig } from '../../service/mcp-store';
import { defaultAuthModeForNewServer, sanitizeCatalogConfig } from './auth-mode';

export type { UserMCPServerConfig } from '../../service/mcp-store';

function toManagerServerConfig(us: UserMCPServerConfig): ServerConfig {
    return sanitizeCatalogConfig({
        id: us.id,
        name: us.name,
        description: us.description,
        tag: us.tag || 'default',
        type: 'streamable-http',
        url: us.url,
        authRequired: us.authRequired,
        authWebsite: us.authWebsite,
        authMode: defaultAuthModeForNewServer(us.authRequired, undefined),
        autoStart: true,
        enabled: true,
    });
}

function registerWithManager(us: UserMCPServerConfig): void {
    try {
        const manager = getManager();
        manager.registerOrUpdate(toManagerServerConfig(us)).catch((err) => {
            console.warn(`[user-store] Failed to register user server "${us.id}" with manager:`, err.message);
        });
    } catch (err: any) {
        console.warn(`[user-store] Failed to register user server "${us.id}" with manager:`, err.message);
    }
}

function unregisterFromManager(serverId: string): void {
    try {
        const manager = getManager();
        manager.unregister(serverId);
    } catch (err: any) {
        console.warn(`[user-store] Failed to unregister user server "${serverId}" from manager:`, err.message);
    }
}

export async function getServerAuthHeaders(serverId: string, userEmail: string): Promise<Record<string, string>> {
    return mcpStore.getUserAuthHeaders(userEmail, serverId);
}

export async function setServerAuthHeaders(
    userEmail: string,
    serverId: string,
    headers: Record<string, string>
): Promise<void> {
    return mcpStore.setUserAuthHeaders(userEmail, serverId, headers);
}

export async function initBuiltinServerAuthHeaders(): Promise<void> {
    // no-op
}

export async function loadUserServers(userEmail?: string): Promise<UserMCPServerConfig[]> {
    return mcpStore.loadUserServers(userEmail);
}

export async function listServersForUser(userEmail: string): Promise<UserMCPServerConfig[]> {
    return mcpStore.listServersVisibleToUser(userEmail);
}

/** Personal HTTP MCP server owned by one user. */
export async function addPersonalServer(
    ownerEmail: string,
    config: Omit<UserMCPServerConfig, 'id' | 'createdAt' | 'authHeaders' | 'authConfigured' | 'ownerEmail' | 'source'>
): Promise<UserMCPServerConfig> {
    const server = await mcpStore.addPersonalServer(ownerEmail, config);
    registerWithManager(server);
    return server;
}

export async function updateUserServer(
    serverId: string,
    updates: Partial<Omit<UserMCPServerConfig, 'id' | 'createdAt'>>
): Promise<UserMCPServerConfig | null> {
    const updated = await mcpStore.updateUserServer(serverId, updates);
    if (!updated) return null;
    registerWithManager(updated);
    return updated;
}

export async function removeUserServer(serverId: string): Promise<boolean> {
    const removed = await mcpStore.removeServer(serverId);
    if (!removed) return false;
    unregisterFromManager(serverId);
    return true;
}

export async function syncUserServersToManager(): Promise<void> {
    try {
        const configs = await mcpStore.loadAllServerConfigs();
        const manager = getManager();
        let n = 0;
        for (const cfg of configs) {
            if (cfg.type !== 'streamable-http' || !cfg.url) continue;
            await manager.registerOrUpdate(sanitizeCatalogConfig(cfg));
            n++;
        }
        console.log(`[user-store] Synced ${n} streamable-http MCP server(s) to MCPServerManager`);
    } catch (err: any) {
        console.warn('[user-store] Failed to sync user servers to manager:', err.message);
    }
}