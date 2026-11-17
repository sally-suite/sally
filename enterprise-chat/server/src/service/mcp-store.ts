import fs from 'fs/promises';
import { Op } from 'sequelize';
import MCPServers from '../models/mcp_servers';
import McpUserCredentials from '../models/mcp_user_credentials';
import { MCP_CONFIG_PATH } from '../constants/paths';
import type { ServerConfig } from '../lib/mcp-gateway/manager';
import { defaultAuthModeForNewServer, resolveAuthMode, sanitizeCatalogConfig } from '../lib/mcp-gateway/auth-mode';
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
    /** Whether the current user has saved credentials (list APIs only). */
    authConfigured?: boolean;
    ownerEmail?: string | null;
    source?: string;
}

function toUserConfig(
    config: ServerConfig,
    createdAt?: Date,
    extras?: { authConfigured?: boolean; ownerEmail?: string | null; source?: string }
): UserMCPServerConfig {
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
        authConfigured: extras?.authConfigured,
        ownerEmail: extras?.ownerEmail ?? null,
        source: extras?.source,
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
 * Personal servers owned by a user (source = 'user' + ownerEmail).
 */
export async function loadUserServers(userEmail?: string): Promise<UserMCPServerConfig[]> {
    const where: Record<string, unknown> = { source: 'user' };
    if (userEmail) where.ownerEmail = userEmail;
    const rows = await MCPServers.findAll({ where });
    return rows.map((row) =>
        toUserConfig((row as any).config, (row as any).createdAt, {
            ownerEmail: (row as any).ownerEmail ?? null,
            source: 'user',
        })
    );
}

/** Enabled server ids the user may use (org catalog + own personal). */
export async function getAccessibleServerIds(userEmail: string): Promise<Set<string>> {
    const rows = await MCPServers.findAll({
        where: {
            enabled: true,
            [Op.or]: [{ ownerEmail: null }, { ownerEmail: userEmail }],
        },
        attributes: ['serverId'],
    });
    return new Set(rows.map((row) => String((row as any).serverId)));
}

const USER_AUTH_CACHE_TTL_MS = 60_000;
const userAuthCache = new Map<string, { headers: Record<string, string>; expires: number }>();

function userAuthCacheKey(userEmail: string, serverId: string): string {
    return `${userEmail}\0${serverId}`;
}

export function invalidateUserAuthHeadersCache(userEmail: string, serverId?: string): void {
    if (serverId) {
        userAuthCache.delete(userAuthCacheKey(userEmail, serverId));
        return;
    }
    for (const key of userAuthCache.keys()) {
        if (key.startsWith(`${userEmail}\0`)) userAuthCache.delete(key);
    }
}

/** Org catalog + personal servers visible to the signed-in user. */
export async function listServersVisibleToUser(userEmail: string): Promise<UserMCPServerConfig[]> {
    const rows = await MCPServers.findAll({
        where: {
            enabled: true,
            [Op.or]: [{ ownerEmail: null }, { ownerEmail: userEmail }],
        },
    });
    const credRows = await McpUserCredentials.findAll({ where: { userEmail } });
    const credByServerId = new Map<string, Record<string, string>>();
    for (const cred of credRows) {
        const sid = String((cred as any).serverId);
        const h = (cred as any).authHeaders;
        if (h && typeof h === 'object') credByServerId.set(sid, { ...h });
    }
    const out: UserMCPServerConfig[] = [];
    for (const row of rows) {
        const cfg = (row as any).config as ServerConfig;
        if (!cfg?.id) continue;
        const mode = resolveAuthMode(cfg);
        let authConfigured = false;
        if (mode === 'user') {
            const headers = credByServerId.get(cfg.id) || {};
            authConfigured = Object.keys(headers).length > 0;
        } else if (mode === 'org') {
            authConfigured = Object.keys(cfg.auth?.headers || {}).length > 0
                || Object.keys(cfg.auth?.envHeaders || {}).length > 0;
        }
        out.push(
            toUserConfig(cfg, (row as any).createdAt, {
                authConfigured,
                ownerEmail: (row as any).ownerEmail ?? null,
                source: (row as any).source,
            })
        );
    }
    return out;
}

export async function getServerRow(serverId: string) {
    return MCPServers.findByPk(serverId);
}

export async function userCanAccessServer(userEmail: string, serverId: string): Promise<boolean> {
    const row = await getServerRow(serverId);
    if (!row) return false;
    const owner = (row as any).ownerEmail as string | null;
    return owner === null || owner === userEmail;
}

/** Org-wide shared headers (authMode = org only). */
export async function getOrgAuthHeaders(serverId: string): Promise<Record<string, string>> {
    const row = await MCPServers.findByPk(serverId);
    if (!row) return {};
    const cfg = (row as any).config as ServerConfig;
    if (resolveAuthMode(cfg) !== 'org') return {};
    return cfg?.auth?.headers || {};
}

/** Admin: set org-level shared headers. */
export async function setOrgAuthHeaders(serverId: string, headers: Record<string, string>): Promise<void> {
    const row = await MCPServers.findByPk(serverId);
    if (!row) return;
    const cfg = { ...(row as any).config } as ServerConfig;
    cfg.authMode = defaultAuthModeForNewServer(cfg.authRequired, headers);
    if (!headers || Object.keys(headers).length === 0) {
        if (cfg.auth) {
            delete cfg.auth.headers;
            if (Object.keys(cfg.auth).length === 0) delete cfg.auth;
        }
    } else {
        cfg.auth = { ...(cfg.auth || {}), headers: { ...headers } };
    }
    await (row as any).update({ config: sanitizeCatalogConfig(cfg) });
}

export async function getUserAuthHeaders(userEmail: string, serverId: string): Promise<Record<string, string>> {
    if (!userEmail) return {};
    const cacheKey = userAuthCacheKey(userEmail, serverId);
    const cached = userAuthCache.get(cacheKey);
    if (cached && Date.now() < cached.expires) {
        return { ...cached.headers };
    }
    const row = await McpUserCredentials.findOne({ where: { userEmail, serverId } });
    if (!row) {
        userAuthCache.set(cacheKey, { headers: {}, expires: Date.now() + USER_AUTH_CACHE_TTL_MS });
        return {};
    }
    const headers = (row as any).authHeaders;
    const out = headers && typeof headers === 'object' ? { ...headers } : {};
    userAuthCache.set(cacheKey, { headers: out, expires: Date.now() + USER_AUTH_CACHE_TTL_MS });
    return out;
}

export async function setUserAuthHeaders(
    userEmail: string,
    serverId: string,
    headers: Record<string, string>
): Promise<void> {
    if (!userEmail) throw new Error('userEmail is required');
    const row = await McpUserCredentials.findOne({ where: { userEmail, serverId } });
    if (!headers || Object.keys(headers).length === 0) {
        if (row) await row.destroy();
        invalidateUserAuthHeadersCache(userEmail, serverId);
        return;
    }
    if (row) {
        await (row as any).update({ authHeaders: { ...headers } });
        invalidateUserAuthHeadersCache(userEmail, serverId);
        return;
    }
    await McpUserCredentials.create({ userEmail, serverId, authHeaders: { ...headers } } as any);
    invalidateUserAuthHeadersCache(userEmail, serverId);
}

export async function deleteUserCredentialsForServer(serverId: string): Promise<void> {
    await McpUserCredentials.destroy({ where: { serverId } });
    for (const key of userAuthCache.keys()) {
        if (key.endsWith(`\0${serverId}`)) userAuthCache.delete(key);
    }
}

/**
 * Insert or update a server config row.
 */
export async function upsertServer(
    config: ServerConfig,
    source: string,
    ownerEmail: string | null = null
): Promise<void> {
    const stored = sanitizeCatalogConfig(config);
    await MCPServers.upsert({
        serverId: stored.id,
        type: stored.type || 'stdio',
        source,
        name: stored.name,
        enabled: stored.enabled !== false,
        ownerEmail,
        config: stored,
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
        throw new Error('authHeaders must be set via user credentials API');
    }

    const stored = sanitizeCatalogConfig(cfg);
    await (row as any).update({
        type: stored.type || 'streamable-http',
        name: stored.name,
        enabled: stored.enabled !== false,
        config: stored,
    });
    return toUserConfig(stored, (row as any).updatedAt, { ownerEmail: (row as any).ownerEmail, source: 'user' });
}

/**
 * Remove a server config by id.
 */
export async function removeServer(serverId: string): Promise<boolean> {
    const row = await MCPServers.findByPk(serverId);
    if (!row) return false;
    await deleteUserCredentialsForServer(serverId);
    await row.destroy();
    return true;
}

export async function addPersonalServer(
    ownerEmail: string,
    config: Omit<UserMCPServerConfig, 'id' | 'createdAt' | 'authHeaders' | 'authConfigured'>
): Promise<UserMCPServerConfig> {
    const id = `user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const serverConfig: ServerConfig = {
        id,
        name: config.name,
        description: config.description,
        tag: config.tag || 'default',
        type: 'streamable-http',
        url: config.url,
        authRequired: config.authRequired ?? false,
        authWebsite: config.authWebsite,
        authMode: defaultAuthModeForNewServer(config.authRequired, undefined),
        autoStart: true,
        enabled: true,
    };
    await upsertServer(serverConfig, 'user', ownerEmail);
    const row = await MCPServers.findByPk(id);
    return toUserConfig(serverConfig, (row as any)?.createdAt, { ownerEmail, source: 'user' });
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
            const cfg = {
                ...(s as ServerConfig),
                authMode: defaultAuthModeForNewServer(
                    (s as ServerConfig).authRequired,
                    (s as ServerConfig).auth?.headers
                ),
            } as ServerConfig;
            await upsertServer(sanitizeCatalogConfig(cfg), s.type === 'builtin' ? 'builtin' : 'config', null);
            imported++;
        } catch (err: any) {
            console.warn(`[mcp-store] Failed to seed server "${s.id}": ${err.message}`);
        }
    }

    if (imported > 0) {
        console.log(`[mcp-store] Seeded/imported ${imported} MCP server(s) into database`);
    }
}


