import { authHeadersForGatewayUrl } from 'chat-list/service/backend-scope';
import { MCPClient, MCPServerInfo, MCPTool, UserMCPServerConfig } from './client';

/**
 * MCPRegistry (Desk version)
 * Manages MCP Gateway HTTP client and caches discovered tools.
 * User-added servers are persisted to the backend (~/.Sally/mcp-user-servers.json)
 * via REST API calls, and all requests (listTools/callTool) go through the Gateway,
 * NOT directly from the browser. This ensures consistency with builtin servers.
 */
export class MCPRegistry {
    readonly client: MCPClient;
    private servers: MCPServerInfo[] = [];
    private toolCache = new Map<string, MCPTool[]>(); // serverId → tools
    private cacheExpiry = new Map<string, number>();  // serverId → timestamp
    private serverAuthHeaders = new Map<string, Record<string, string>>(); // serverId -> auth headers
    private readonly cacheTTL: number;
    private readonly gatewayUrl: string;
    private readonly userServersApi: string;

    // User-added servers (local mirror of backend state)
    private userServers: UserMCPServerConfig[] = [];
    private userServersLoaded = false;

    constructor(
        gatewayUrl: string,
        options: { cacheTTL?: number; requestTimeout?: number; reconnectInterval?: number; proxyBaseUrl?: string } = {}
    ) {
        this.cacheTTL = options.cacheTTL ?? 5 * 60 * 1000; // 5 min default
        this.client = new MCPClient(gatewayUrl, {
            requestTimeout: options.requestTimeout,
            reconnectInterval: options.reconnectInterval,
        });
        this.gatewayUrl = gatewayUrl.replace(/\/+$/, '');
        this.userServersApi = `${this.gatewayUrl}/user/servers`;

        // Keep compatibility with callback updates.
        this.client.onServerList((servers) => {
            this.servers = servers;
            // Invalidate tool cache for servers that changed status
            for (const s of servers) {
                if (s.status !== 'running' && s.status !== 'connected') {
                    this.toolCache.delete(s.id);
                    this.cacheExpiry.delete(s.id);
                }
            }
        });
    }

    /** Connect to the gateway and fetch initial server list. */
    async connect() {
        await this.client.connect();
        this.servers = await this.client.listServers();
        // Load user server configs from backend
        await this._loadUserServers();
    }

    /** Disconnect from the gateway. */
    disconnect() {
        this.client.disconnect();
    }

    /** Get the current list of MCP servers (gateway + user-added). */
    getServers(): MCPServerInfo[] {
        // Gateway now returns both builtin and user-added servers.
        // Tag user servers based on our local userServers list.
        return this.servers.map((s) => ({
            ...s,
            source: this.isUserServer(s.id) ? 'user' as const : 'builtin' as const,
        }));
    }

    /**
     * Refresh the server list from the gateway.
     * Use this instead of getServers() when you need up-to-date data
     * (e.g. when the user opens the MCP Manager dialog) to avoid
     * loading stale/empty data if connect() hasn't finished yet.
     */
    async refreshServers(): Promise<MCPServerInfo[]> {
        try {
            const fresh = await this.client.listServers();
            this.servers = fresh;
        } catch (err) {
            console.warn('[MCPRegistry] Failed to refresh server list:', err);
        }
        return this.getServers();
    }

    // ─── User server management ──────────────────────────────────────────────────

    /** Load user servers from backend API. */
    private async _gatewayAuthHeaders(): Promise<Record<string, string>> {
        return authHeadersForGatewayUrl(this.gatewayUrl);
    }

    private async _loadUserServers(): Promise<void> {
        try {
            const authHeaders = await this._gatewayAuthHeaders();
            const res = await fetch(this.userServersApi, {
                headers: authHeaders,
            });
            if (!res.ok) {
                console.warn(`[MCPRegistry] Failed to load user servers: HTTP ${res.status}`);
                return;
            }
            const data = await res.json();
            this.userServers = data.servers ?? [];
            this.userServersLoaded = true;
        } catch (err) {
            console.warn('[MCPRegistry] Failed to load user servers from backend:', err);
        }
    }

    /** Add a user-specified MCP server (persisted to backend via API). */
    async addUserServer(config: Omit<UserMCPServerConfig, 'id' | 'createdAt'>): Promise<UserMCPServerConfig> {
        const authHeaders = await this._gatewayAuthHeaders();
        const res = await fetch(this.userServersApi, {
            method: 'POST',
            headers: { 'content-type': 'application/json', ...authHeaders },
            body: JSON.stringify(config),
        });
        if (!res.ok) {
            const text = await res.text();
            throw new Error(`Failed to add user server: HTTP ${res.status} ${text}`);
        }
        const data = await res.json();
        const server: UserMCPServerConfig = data.server;

        this.userServers.push(server);

        // Refresh the gateway server list so the new server appears in getServers()
        try {
            this.servers = await this.client.listServers();
        } catch (err) {
            console.warn('[MCPRegistry] Failed to refresh server list after adding user server:', err);
        }

        return server;
    }

    /** Remove a user-added MCP server. */
    async removeUserServer(serverId: string) {
        const authHeaders = await this._gatewayAuthHeaders();
        const res = await fetch(`${this.userServersApi}/${encodeURIComponent(serverId)}`, {
            method: 'DELETE',
            headers: authHeaders,
        });
        if (!res.ok) {
            const text = await res.text();
            throw new Error(`Failed to remove user server: HTTP ${res.status} ${text}`);
        }

        this.userServers = this.userServers.filter((s) => s.id !== serverId);
        this.toolCache.delete(serverId);
        this.cacheExpiry.delete(serverId);
        this.serverAuthHeaders.delete(serverId);

        // Refresh the gateway server list so the removed server disappears from getServers()
        try {
            this.servers = await this.client.listServers();
        } catch (err) {
            console.warn('[MCPRegistry] Failed to refresh server list after removing user server:', err);
        }
    }

    /** Get user-added server configs. */
    getUserServers(): UserMCPServerConfig[] {
        return [...this.userServers];
    }

    /** Check if a server is user-added. */
    isUserServer(serverId: string): boolean {
        return this.userServers.some((s) => s.id === serverId);
    }

    // ─── Auth headers ────────────────────────────────────────────────────────────

    setPassthroughAuthHeaders(headers: Record<string, string>) {
        this.client.setPassthroughAuthHeaders(headers);
    }

    async setServerAuthHeaders(serverId: string, headers: Record<string, string>) {
        if (!serverId) return;

        // Persist auth headers to backend for ALL servers (builtin + user)
        // via mcp-auth-headers.json
        try {
            const gatewayAuth = await this._gatewayAuthHeaders();
            await fetch(`${this.userServersApi}/${encodeURIComponent(serverId)}`, {
                method: 'PUT',
                headers: { 'content-type': 'application/json', ...gatewayAuth },
                body: JSON.stringify({ authHeaders: headers }),
            });
        } catch (err) {
            console.warn('[MCPRegistry] Failed to persist auth headers:', err);
        }

        if (!headers || Object.keys(headers).length === 0) {
            this.serverAuthHeaders.delete(serverId);
        } else {
            this.serverAuthHeaders.set(serverId, { ...headers });
        }
        this.invalidateCache(serverId);
    }

    getServerAuthHeaders(serverId: string): Record<string, string> {
        return { ...(this.serverAuthHeaders.get(serverId) || {}) };
    }

    /**
     * Fetch persisted auth headers for a specific server from the backend.
     * This works for both builtin and user servers.
     */
    async fetchServerAuthHeaders(serverId: string): Promise<Record<string, string>> {
        try {
            const authHeaders = await this._gatewayAuthHeaders();
            const res = await fetch(`${this.userServersApi}/${encodeURIComponent(serverId)}`, {
                headers: authHeaders,
            });
            if (!res.ok) return {};
            const data = await res.json();
            return data.authHeaders || {};
        } catch {
            return {};
        }
    }

    async listTools(serverId: string): Promise<MCPTool[]> {
        return this._getToolsForServer(serverId, true);
    }

    /**
     * Discover all tools from all MCP servers (gateway + user).
     * Results are cached per-server for `cacheTTL` ms.
     * All requests go through the Gateway, not directly from browser.
     */
    async discoverTools(): Promise<MCPTool[]> {
        const all = this.getServers();
        const runningServers = all.filter(
            (s) => s.status === 'running' || s.status === 'connected'
        );
        const allTools: MCPTool[] = [];

        await Promise.allSettled(
            runningServers.map(async (server) => {
                const tools = await this._getToolsForServer(server.id);
                allTools.push(...tools);
            })
        );
        return allTools;
    }

    /** Call a tool on the appropriate MCP server. All requests go through Gateway. */
    async callTool(serverId: string, toolName: string, args: Record<string, unknown>): Promise<string> {
        return this.client.callTool(serverId, toolName, args, this.getServerAuthHeaders(serverId));
    }

    /** Invalidate the tool cache for a server (e.g. after reconnect). */
    invalidateCache(serverId?: string) {
        if (serverId) {
            this.toolCache.delete(serverId);
            this.cacheExpiry.delete(serverId);
        } else {
            this.toolCache.clear();
            this.cacheExpiry.clear();
        }
    }

    // ─── Private ─────────────────────────────────────────────────────────────────

    private async _getToolsForServer(serverId: string, forceRefresh = false): Promise<MCPTool[]> {
        const expiry = this.cacheExpiry.get(serverId) ?? 0;
        if (!forceRefresh && Date.now() < expiry && this.toolCache.has(serverId)) {
            return this.toolCache.get(serverId)!;
        }

        try {
            // All tools requests go through Gateway - no DirectMCPClient
            const tools = await this.client.listTools(serverId, this.getServerAuthHeaders(serverId));
            this.toolCache.set(serverId, tools);
            this.cacheExpiry.set(serverId, Date.now() + this.cacheTTL);
            return tools;
        } catch (err) {
            console.warn(`[MCPRegistry] Failed to list tools for "${serverId}":`, err);
            return [];
        }
    }
}
