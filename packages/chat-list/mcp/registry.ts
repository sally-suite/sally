import { MCPClient, MCPServerInfo, MCPTool, DirectMCPClient, UserMCPServerConfig } from './client';

const USER_SERVERS_KEY = 'mcp-user-servers';

function loadUserServers(): UserMCPServerConfig[] {
    try {
        const raw = localStorage.getItem(USER_SERVERS_KEY);
        return raw ? JSON.parse(raw) : [];
    } catch {
        return [];
    }
}

function saveUserServers(servers: UserMCPServerConfig[]) {
    localStorage.setItem(USER_SERVERS_KEY, JSON.stringify(servers));
}

/**
 * MCPRegistry
 * Manages MCP Gateway HTTP client and caches discovered tools.
 * Also manages user-added MCP servers with direct connections.
 * Provides a unified interface for the Agent framework to discover and call MCP tools.
 */
export class MCPRegistry {
    readonly client: MCPClient;
    private servers: MCPServerInfo[] = [];
    private toolCache = new Map<string, MCPTool[]>(); // serverId → tools
    private cacheExpiry = new Map<string, number>();  // serverId → timestamp
    private serverAuthHeaders = new Map<string, Record<string, string>>(); // serverId -> auth headers
    private readonly cacheTTL: number;
    private readonly proxyBaseUrl: string;

    // User-added servers
    private userServers: UserMCPServerConfig[] = [];
    private directClients = new Map<string, DirectMCPClient>(); // serverId → client

    constructor(
        gatewayUrl: string,
        options: { cacheTTL?: number; requestTimeout?: number; reconnectInterval?: number; proxyBaseUrl?: string } = {}
    ) {
        this.cacheTTL = options.cacheTTL ?? 5 * 60 * 1000; // 5 min default
        this.proxyBaseUrl = options.proxyBaseUrl || '';
        this.client = new MCPClient(gatewayUrl, {
            requestTimeout: options.requestTimeout,
            reconnectInterval: options.reconnectInterval,
        });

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

        // Load persisted user servers
        this.userServers = loadUserServers();
        for (const us of this.userServers) {
            this.directClients.set(us.id, new DirectMCPClient(us.url, this.proxyBaseUrl));
        }
    }

    /** Connect to the gateway and fetch initial server list. */
    async connect() {
        await this.client.connect();
        this.servers = await this.client.listServers();
    }

    /** Disconnect from the gateway. */
    disconnect() {
        this.client.disconnect();
    }

    /** Get the current list of MCP servers (gateway + user-added). */
    getServers(): MCPServerInfo[] {
        const userServerInfos: MCPServerInfo[] = this.userServers.map((us) => ({
            id: us.id,
            name: us.name,
            description: us.description,
            tag: us.tag || 'default',
            type: 'streamable-http',
            status: 'connected',
            source: 'user' as const,
            url: us.url,
            authRequired: us.authRequired,
            authWebsite: us.authWebsite,
        }));
        // Tag gateway servers as builtin
        const gatewayServers = this.servers.map((s) => ({
            ...s,
            source: 'builtin' as const,
        }));
        return [...gatewayServers, ...userServerInfos];
    }

    // ─── User server management ──────────────────────────────────────────────────

    /** Add a user-specified MCP server (persisted to localStorage). */
    addUserServer(config: Omit<UserMCPServerConfig, 'id' | 'createdAt'>): UserMCPServerConfig {
        const id = `user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const server: UserMCPServerConfig = {
            ...config,
            id,
            createdAt: Date.now(),
        };
        this.userServers.push(server);
        this.directClients.set(id, new DirectMCPClient(server.url, this.proxyBaseUrl));
        saveUserServers(this.userServers);
        return server;
    }

    /** Remove a user-added MCP server. */
    removeUserServer(serverId: string) {
        this.userServers = this.userServers.filter((s) => s.id !== serverId);
        this.directClients.delete(serverId);
        this.toolCache.delete(serverId);
        this.cacheExpiry.delete(serverId);
        this.serverAuthHeaders.delete(serverId);
        saveUserServers(this.userServers);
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

    setServerAuthHeaders(serverId: string, headers: Record<string, string>) {
        if (!serverId) return;
        if (!headers || Object.keys(headers).length === 0) {
            this.serverAuthHeaders.delete(serverId);
        } else {
            this.serverAuthHeaders.set(serverId, { ...headers });
        }
        // Apply to direct client for user servers
        const dc = this.directClients.get(serverId);
        if (dc) {
            dc.setAuthHeaders(headers || {});
        }
        this.invalidateCache(serverId);
    }

    getServerAuthHeaders(serverId: string): Record<string, string> {
        return { ...(this.serverAuthHeaders.get(serverId) || {}) };
    }

    async listTools(serverId: string): Promise<MCPTool[]> {
        return this._getToolsForServer(serverId, true);
    }

    /**
     * Discover all tools from all MCP servers (gateway + user).
     * Results are cached per-server for `cacheTTL` ms.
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

    /** Call a tool on the appropriate MCP server. */
    async callTool(serverId: string, toolName: string, args: Record<string, unknown>): Promise<string> {
        const dc = this.directClients.get(serverId);
        if (dc) {
            return dc.callTool(serverId, toolName, args);
        }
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
            const dc = this.directClients.get(serverId);
            let tools: MCPTool[];
            if (dc) {
                dc.setAuthHeaders(this.getServerAuthHeaders(serverId));
                tools = await dc.listTools(serverId);
            } else {
                tools = await this.client.listTools(serverId, this.getServerAuthHeaders(serverId));
            }
            this.toolCache.set(serverId, tools);
            this.cacheExpiry.set(serverId, Date.now() + this.cacheTTL);
            return tools;
        } catch (err) {
            console.warn(`[MCPRegistry] Failed to list tools for "${serverId}":`, err);
            return [];
        }
    }
}
