import { MCPClient, MCPServerConfig, MCPServerInfo, MCPTool } from './client';

/**
 * MCPRegistry
 * Manages connections to MCP Gateway servers and caches discovered tools.
 * Provides a unified interface for the Agent framework to discover and call MCP tools.
 */
export class MCPRegistry {
    readonly client: MCPClient;
    private servers: MCPServerInfo[] = [];
    private toolCache = new Map<string, MCPTool[]>(); // serverId → tools
    private cacheExpiry = new Map<string, number>();  // serverId → timestamp
    private readonly cacheTTL: number;

    constructor(
        gatewayUrl: string,
        options: { cacheTTL?: number; requestTimeout?: number; reconnectInterval?: number } = {}
    ) {
        this.cacheTTL = options.cacheTTL ?? 5 * 60 * 1000; // 5 min default
        this.client = new MCPClient(gatewayUrl, {
            requestTimeout: options.requestTimeout,
            reconnectInterval: options.reconnectInterval,
        });

        // Listen for gateway push updates
        this.client.onServerList((servers) => {
            this.servers = servers;
            console.log(servers)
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
    }

    /** Disconnect from the gateway. */
    disconnect() {
        this.client.disconnect();
    }

    /** Get the current list of MCP servers. */
    getServers(): MCPServerInfo[] {
        return this.servers;
    }

    /**
     * Discover all tools from all running MCP servers.
     * Results are cached per-server for `cacheTTL` ms.
     */
    async discoverTools(): Promise<MCPTool[]> {
        const runningServers = this.servers.filter((s) => s.status === 'running' || s.status === 'connected');
        const allTools: MCPTool[] = [];

        await Promise.allSettled(
            runningServers.map(async (server) => {
                const tools = await this._getToolsForServer(server.id);
                allTools.push(...tools);
            })
        );
        console.log(allTools)
        return allTools;
    }

    /** Call a tool on the appropriate MCP server. */
    async callTool(serverId: string, toolName: string, args: Record<string, unknown>): Promise<string> {
        return this.client.callTool(serverId, toolName, args);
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

    private async _getToolsForServer(serverId: string): Promise<MCPTool[]> {
        const expiry = this.cacheExpiry.get(serverId) ?? 0;
        if (Date.now() < expiry && this.toolCache.has(serverId)) {
            return this.toolCache.get(serverId)!;
        }

        try {
            const tools = await this.client.listTools(serverId);
            console.log(tools)
            this.toolCache.set(serverId, tools);
            this.cacheExpiry.set(serverId, Date.now() + this.cacheTTL);
            return tools;
        } catch (err) {
            console.warn(`[MCPRegistry] Failed to list tools for "${serverId}":`, err);
            return [];
        }
    }
}
