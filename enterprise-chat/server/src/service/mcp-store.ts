import fs from 'fs/promises';
import path from 'path';
import MCPServers from '../models/mcp_servers';
import { DATA_DIR, MCP_CONFIG_PATH, MCP_AUTH_HEADERS_PATH } from '../constants/paths';
import type { ServerConfig } from '../lib/mcp-gateway/manager';
import defaultMCPConfig from '../config.json';

/**
 * User-added MCP server config (streamable-http). Mirrors the shape used by the
 * legacy mcp-user-servers.json so existing endpoints keep working.
 */
export interface UserMCPServerConfig {
    id: string;
    name: string;
    description?: string;
    tag?: string;
    locale?: string | null;
    url: string;
    createdAt: number;
    authRequired?: boolean;
    authWebsite?: string;
    authHeaders?: Record<string, string>;
}

function toUserConfig(config: ServerConfig, createdAt?: Date): UserMCPServerConfig {
    return {
        id: config.id,
        name: config.name,
        description: config.description,
        tag: config.tag,
        locale: config.locale ?? null,
        url: config.url || '',
        createdAt: createdAt ? createdAt.getTime() : Date.now(),
        authRequired: config.authRequired,
        authWebsite: config.authWebsite,
        authHeaders: config.auth?.headers,
    };
}

/**
 * Load every server config from the database (single source of truth).
 */
export async function loadAllServerConfigs(): Promise<ServerConfig[]> {
    const rows = await MCPServers.findAll({});
    const out: ServerConfig[] = [];
    for (const row of rows) {
        const cfg = (row as any).config;
        if (cfg && typeof cfg === 'object' && cfg.id) {
            out.push(cfg as ServerConfig);
        }
    }
    return out;
}

/**
 * Load user-added servers (source = 'user').
 */
export async function loadUserServers(): Promise<UserMCPServerConfig[]> {
    const rows = await MCPServers.findAll({ where: { source: 'user' } });
    return rows.map((row) => toUserConfig((row as any).config, (row as any).createdAt));
}

/**
 * Get persisted auth headers for a server.
 */
export async function getAuthHeaders(serverId: string): Promise<Record<string, string>> {
    const row = await MCPServers.findByPk(serverId);
    if (!row) return {};
    const cfg = (row as any).config;
    return cfg?.auth?.headers || {};
}

/**
 * Set persisted auth headers for a server.
 */
export async function setAuthHeaders(serverId: string, headers: Record<string, string>): Promise<void> {
    const row = await MCPServers.findByPk(serverId);
    if (!row) return;
    const cfg = { ...(row as any).config };
    if (!headers || Object.keys(headers).length === 0) {
        if (cfg.auth) {
            delete cfg.auth.headers;
            if (Object.keys(cfg.auth).length === 0) delete cfg.auth;
        }
    } else {
        cfg.auth = { ...(cfg.auth || {}), headers: { ...headers } };
    }
    await (row as any).update({ config: cfg });
}

/**
 * Insert or update a server config row.
 */
export async function upsertServer(config: ServerConfig, source: string): Promise<void> {
    await MCPServers.upsert({
        serverId: config.id,
        type: config.type || 'stdio',
        source,
        name: config.name,
        enabled: config.enabled !== false,
        config,
    } as any);
}

/**
 * Update a user-added server by id (source = 'user').
 */
export async function updateUserServer(
    serverId: string,
    updates: Partial<Omit<UserMCPServerConfig, 'id' | 'createdAt'>>
): Promise<UserMCPServerConfig | null> {
    const row = await MCPServers.findOne({ where: { serverId, source: 'user' } });
    if (!row) return null;
    const cfg = { ...(row as any).config } as ServerConfig;

    if (updates.name !== undefined) cfg.name = updates.name;
    if (updates.description !== undefined) cfg.description = updates.description;
    if (updates.tag !== undefined) cfg.tag = updates.tag;
    if (updates.url !== undefined) cfg.url = updates.url;
    if (updates.authRequired !== undefined) cfg.authRequired = updates.authRequired;
    if (updates.authWebsite !== undefined) cfg.authWebsite = updates.authWebsite;
    if (updates.authHeaders !== undefined) {
        cfg.auth = { ...(cfg.auth || {}), headers: { ...updates.authHeaders } };
    }

    await (row as any).update({
        type: cfg.type || 'streamable-http',
        name: cfg.name,
        enabled: cfg.enabled !== false,
        config: cfg,
    });
    return toUserConfig(cfg, (row as any).updatedAt);
}

/**
 * Remove a server config by id.
 */
export async function removeServer(serverId: string): Promise<boolean> {
    const row = await MCPServers.findByPk(serverId);
    if (!row) return false;
    await row.destroy();
    return true;
}

/**
 * Ensure the database is populated with the default/legacy MCP servers.
 * Defaults come from data/config/mcp.json when present, otherwise from the
 * bundled default config (src/config.json) — which includes the builtin
 * services as well as the 北大法宝 law-search services and Tavily. Each server
 * is added idempotently (by id) so existing rows are never overwritten.
 */
export async function ensureSeeded(): Promise<void> {
    let seedServers: any[] = [];
    try {
        const raw = await fs.readFile(MCP_CONFIG_PATH, 'utf-8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.servers)) seedServers = parsed.servers;
    } catch {
        // data/config/mcp.json missing — fall through to bundled defaults.
    }
    if (seedServers.length === 0 && Array.isArray(defaultMCPConfig.servers)) {
        seedServers = defaultMCPConfig.servers;
    }

    let imported = 0;
    for (const s of seedServers) {
        if (!s || !s.id) continue;
        try {
            if (await MCPServers.findByPk(s.id)) continue;
            await upsertServer(s as ServerConfig, s.type === 'builtin' ? 'builtin' : 'config');
            imported++;
        } catch (err: any) {
            console.warn(`[mcp-store] Failed to seed server "${s.id}": ${err.message}`);
        }
    }

    // One-time migration of legacy user-added servers (add only if missing).
    try {
        const raw = await fs.readFile(path.join(DATA_DIR, 'mcp-user-servers.json'), 'utf-8');
        const servers = JSON.parse(raw);
        if (Array.isArray(servers)) {
            for (const s of servers) {
                if (!s || !s.id) continue;
                if (await MCPServers.findByPk(s.id)) continue;
                await upsertServer(
                    {
                        id: s.id,
                        name: s.name,
                        description: s.description,
                        tag: s.tag || 'default',
                        type: 'streamable-http',
                        url: s.url,
                        authRequired: s.authRequired,
                        authWebsite: s.authWebsite,
                        auth: s.authHeaders ? { headers: s.authHeaders } : undefined,
                        autoStart: true,
                        enabled: true,
                    } as ServerConfig,
                    'user'
                );
                imported++;
            }
        }
    } catch {
        // mcp-user-servers.json missing — ignore.
    }

    // One-time migration of legacy auth headers (set only if not already set).
    try {
        const raw = await fs.readFile(MCP_AUTH_HEADERS_PATH, 'utf-8');
        const store = JSON.parse(raw);
        if (store && typeof store === 'object') {
            for (const [serverId, headers] of Object.entries(store)) {
                if (headers && typeof headers === 'object' && Object.keys(headers as object).length > 0) {
                    const existing = await getAuthHeaders(serverId);
                    if (Object.keys(existing).length > 0) continue;
                    await setAuthHeaders(serverId, headers as Record<string, string>);
                }
            }
        }
    } catch {
        // mcp-auth-headers.json missing — ignore.
    }

    if (imported > 0) {
        console.log(`[mcp-store] Seeded/imported ${imported} MCP server(s) into database`);
    }
}


