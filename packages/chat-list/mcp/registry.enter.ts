import { authHeadersForGatewayUrl } from 'chat-list/service/backend-scope';
import { MCPClient, MCPServerInfo, MCPTool, UserMCPServerConfig } from './client';

/**
 * MCPRegistry (Enterprise / enter build)
 * Gateway-backed; per-user credentials via PUT/GET …/user/servers/:id/credentials.
 * Org catalog servers (ownerEmail null) share URL/metadata; secrets never live in admin config.
 */
export class MCPRegistry {
    readonly client: MCPClient;
    private servers: MCPServerInfo[] = [];
    private toolCache = new Map<string, MCPTool[]>();
    private cacheExpiry = new Map<string, number>();
    private serverAuthHeaders = new Map<string, Record<string, string>>();
    private readonly cacheTTL: number;
    private readonly gatewayUrl: string;
    private readonly userServersApi: string;

    private userServers: UserMCPServerConfig[] = [];
    private userServersLoaded = false;

    constructor(
        gatewayUrl: string,
        options: { cacheTTL?: number; requestTimeout?: number; reconnectInterval?: number; proxyBaseUrl?: string } = {}
    ) {
        this.cacheTTL = options.cacheTTL ?? 5 * 60 * 1000;
        this.client = new MCPClient(gatewayUrl, {
            requestTimeout: options.requestTimeout,
            reconnectInterval: options.reconnectInterval,
        });
        this.gatewayUrl = gatewayUrl.replace(/\/+$/, '');
        this.userServersApi = `${this.gatewayUrl}/user/servers`;

        this.client.onServerList((servers) => {
            this.servers = servers;
            for (const s of servers) {
                if (s.status !== 'running' && s.status !== 'connected') {
                    this.toolCache.delete(s.id);
                    this.cacheExpiry.delete(s.id);
                }
            }
        });
    }

    async connect() {
        await this.client.connect();
        this.servers = await this.client.listServers();
        await this._loadUserServers();
    }

    disconnect() {
        this.client.disconnect();
    }

    getServers(): MCPServerInfo[] {
        return this.servers.map((s) => ({
            ...s,
            source: this.isPersonalServer(s.id) ? 'user' as const : 'builtin' as const,
        }));
    }

    async refreshServers(): Promise<MCPServerInfo[]> {
        try {
            const fresh = await this.client.listServers();
            this.servers = fresh;
            await this._loadUserServers();
        } catch (err) {
            console.warn('[MCPRegistry] Failed to refresh server list:', err);
        }
        return this.getServers();
    }

    private async _gatewayAuthHeaders(): Promise<Record<string, string>> {
        return authHeadersForGatewayUrl(this.gatewayUrl);
    }

    private async _loadUserServers(): Promise<void> {
        try {
            const authHeaders = await this._gatewayAuthHeaders();
            const res = await fetch(this.userServersApi, { headers: authHeaders });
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

    async addUserServer(config: Omit<UserMCPServerConfig, 'id' | 'createdAt'>): Promise<UserMCPServerConfig> {
        const { authHeaders, ...rest } = config as UserMCPServerConfig;
        const gatewayAuth = await this._gatewayAuthHeaders();
        const res = await fetch(this.userServersApi, {
            method: 'POST',
            headers: { 'content-type': 'application/json', ...gatewayAuth },
            body: JSON.stringify(rest),
        });
        if (!res.ok) {
            const text = await res.text();
            throw new Error(`Failed to add user server: HTTP ${res.status} ${text}`);
        }
        const data = await res.json();
        const server: UserMCPServerConfig = data.server;

        if (authHeaders && Object.keys(authHeaders).length > 0) {
            await this.setServerAuthHeaders(server.id, authHeaders);
        }

        this.userServers.push(server);
        try {
            this.servers = await this.client.listServers();
        } catch (err) {
            console.warn('[MCPRegistry] Failed to refresh server list after adding user server:', err);
        }
        return server;
    }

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

        try {
            this.servers = await this.client.listServers();
        } catch (err) {
            console.warn('[MCPRegistry] Failed to refresh server list after removing user server:', err);
        }
    }

    getUserServers(): UserMCPServerConfig[] {
        return [...this.userServers];
    }

    isPersonalServer(serverId: string): boolean {
        const row = this.userServers.find((s) => s.id === serverId);
        return !!row && !!row.ownerEmail;
    }

    isUserServer(serverId: string): boolean {
        return this.isPersonalServer(serverId);
    }

    setPassthroughAuthHeaders(headers: Record<string, string>) {
        this.client.setPassthroughAuthHeaders(headers);
    }

    async setServerAuthHeaders(serverId: string, headers: Record<string, string>) {
        if (!serverId) return;

        try {
            const gatewayAuth = await this._gatewayAuthHeaders();
            await fetch(`${this.userServersApi}/${encodeURIComponent(serverId)}/credentials`, {
                method: 'PUT',
                headers: { 'content-type': 'application/json', ...gatewayAuth },
                body: JSON.stringify({ authHeaders: headers }),
            });
        } catch (err) {
            console.warn('[MCPRegistry] Failed to persist credentials:', err);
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

    async fetchServerAuthHeaders(serverId: string): Promise<Record<string, string>> {
        try {
            const gatewayAuth = await this._gatewayAuthHeaders();
            const res = await fetch(`${this.userServersApi}/${encodeURIComponent(serverId)}/credentials`, {
                headers: gatewayAuth,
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

    async discoverTools(): Promise<MCPTool[]> {
        const all = this.getServers();
        const runningServers = all.filter((s) => s.status === 'running' || s.status === 'connected');
        const allTools: MCPTool[] = [];
        await Promise.allSettled(
            runningServers.map(async (server) => {
                const tools = await this._getToolsForServer(server.id);
                allTools.push(...tools);
            })
        );
        return allTools;
    }

    async callTool(serverId: string, toolName: string, args: Record<string, unknown>): Promise<string> {
        return this.client.callTool(serverId, toolName, args, this.getServerAuthHeaders(serverId));
    }

    invalidateCache(serverId?: string) {
        if (serverId) {
            this.toolCache.delete(serverId);
            this.cacheExpiry.delete(serverId);
        } else {
            this.toolCache.clear();
            this.cacheExpiry.clear();
        }
    }

    private async _getToolsForServer(serverId: string, forceRefresh = false): Promise<MCPTool[]> {
        const expiry = this.cacheExpiry.get(serverId) ?? 0;
        if (!forceRefresh && Date.now() < expiry && this.toolCache.has(serverId)) {
            return this.toolCache.get(serverId)!;
        }

        try {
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