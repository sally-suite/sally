import { uuid } from 'chat-list/utils';

export interface MCPServerConfig {
    id: string;
    name: string;
    description?: string;
    url: string;
    enabled?: boolean;
}

export interface MCPServerInfo {
    id: string;
    name: string;
    description?: string;
    status: 'running' | 'stopped' | 'error' | 'connected' | 'disconnected';
    capabilities?: {
        tools?: boolean | any;
        resources?: boolean | any;
    };
    enabled?: boolean;
}

export interface MCPTool {
    name: string;
    description: string;
    inputSchema: {
        type: 'object';
        properties: Record<string, unknown>;
        required?: string[];
    };
    serverId: string;
}

type PendingRequest = {
    resolve: (value: unknown) => void;
    reject: (reason: Error) => void;
    timeout: ReturnType<typeof setTimeout>;
};

/**
 * MCPClient
 * Browser WebSocket client for the MCP Gateway server.
 * Handles connection, reconnection, and JSON-RPC request/response.
 */
export class MCPClient {
    ws: WebSocket | null = null;
    pending = new Map<string, PendingRequest>();
    onServerListCallback?: (servers: MCPServerInfo[]) => void;
    reconnectTimer?: ReturnType<typeof setTimeout>;
    destroyed = false;
    url: string;
    options: {
        requestTimeout?: number;
        reconnectInterval?: number;
    }
    constructor(
        url: string,
        options: {
            requestTimeout?: number;
            reconnectInterval?: number;
        } = {}
    ) {
        this.url = url;
        this.options = options;
    }

    /**
     * Connect to the MCP Gateway WebSocket server.
     */
    connect(): Promise<void> {
        return new Promise((resolve, reject) => {
            if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                resolve();
                return;
            }

            this.ws = new WebSocket(this.url);

            this.ws.onopen = () => {
                console.log('[MCPClient] Connected to', this.url);
                resolve();
            };

            this.ws.onerror = (e) => {
                console.error('[MCPClient] WebSocket error', e);
                reject(new Error('WebSocket connection failed'));
            };

            this.ws.onclose = () => {
                console.warn('[MCPClient] Disconnected');
                this._rejectAllPending('Connection closed');
                if (!this.destroyed) {
                    this._scheduleReconnect();
                }
            };

            this.ws.onmessage = (event) => {
                this._handleMessage(event.data);
            };
        });
    }

    /** Disconnect and stop reconnecting. */
    disconnect() {
        this.destroyed = true;
        if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
        this.ws?.close();
        this.ws = null;
    }

    /** Register a callback for when the gateway pushes a server list update. */
    onServerList(cb: (servers: MCPServerInfo[]) => void) {
        this.onServerListCallback = cb;
    }

    /** Ask the gateway for the current server list. */
    async listServers(): Promise<MCPServerInfo[]> {
        const result = await this._request('gateway/list_servers', undefined, undefined);
        return (result as any).servers ?? [];
    }

    /** List tools from a specific MCP server. */
    async listTools(serverId: string): Promise<MCPTool[]> {
        const result = await this._request('tools/list', {}, serverId);
        return ((result as any).tools ?? []).map((t: any) => ({ ...t, serverId }));
    }

    /** Call a tool on a specific MCP server. */
    async callTool(serverId: string, toolName: string, args: Record<string, unknown>): Promise<string> {
        const result = await this._request(
            'tools/call',
            { name: toolName, arguments: args },
            serverId
        );
        // Extract text from MCP content array
        const content: Array<{ type: string; text?: string }> = (result as any).content ?? [];
        return content
            .filter((c) => c.type === 'text')
            .map((c) => c.text ?? '')
            .join('\n') || JSON.stringify(result);
    }

    get isConnected() {
        return this.ws?.readyState === WebSocket.OPEN;
    }

    // ─── Private ─────────────────────────────────────────────────────────────────

    private _request(method: string, params: unknown, serverId: string | undefined): Promise<unknown> {
        return new Promise((resolve, reject) => {
            if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
                reject(new Error('MCPClient is not connected'));
                return;
            }

            const id = uuid();
            const timeout = setTimeout(() => {
                this.pending.delete(id);
                reject(new Error(`MCP request "${method}" timed out`));
            }, this.options.requestTimeout ?? 30_000);

            this.pending.set(id, { resolve, reject, timeout });

            const message: Record<string, unknown> = { jsonrpc: '2.0', id, method };
            if (params !== undefined) message.params = params;
            if (serverId) message.serverId = serverId;

            this.ws.send(JSON.stringify(message));
        });
    }

    private _handleMessage(data: string) {
        console.log(data)
        let msg: any;
        try {
            msg = JSON.parse(data);
        } catch {
            return;
        }

        // Gateway push notification (no id)
        if (!msg.id && msg.method === 'gateway/server_list') {
            this.onServerListCallback?.(msg.params?.servers ?? []);
            return;
        }

        const pending = this.pending.get(msg.id);
        if (!pending) return;

        clearTimeout(pending.timeout);
        this.pending.delete(msg.id);

        if (msg.error) {
            pending.reject(new Error(`MCP error ${msg.error.code}: ${msg.error.message}`));
        } else {
            pending.resolve(msg.result);
        }
    }

    private _rejectAllPending(reason: string) {
        for (const [, req] of this.pending) {
            clearTimeout(req.timeout);
            req.reject(new Error(reason));
        }
        this.pending.clear();
    }

    private _scheduleReconnect() {
        const interval = this.options.reconnectInterval ?? 5_000;
        this.reconnectTimer = setTimeout(() => {
            console.log('[MCPClient] Reconnecting...');
            this.connect().catch(() => {/* will retry again on close */ });
        }, interval);
    }
}
