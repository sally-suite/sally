import { getToken } from 'chat-list/local/local';
import { authHeadersForGatewayUrl } from 'chat-list/service/backend-scope';
import { uuid } from 'chat-list/utils';

export interface MCPServerConfig {
    id: string;
    name: string;
    description?: string;
    tag?: string;
    url: string;
    enabled?: boolean;
}

export interface MCPServerInfo {
    id: string;
    name: string;
    description?: string;
    tag?: string;
    locale?: string | null;
    type?: 'stdio' | 'streamable-http' | string;
    status: 'running' | 'stopped' | 'error' | 'connected' | 'disconnected';
    capabilities?: {
        tools?: boolean | any;
        resources?: boolean | any;
    };
    enabled?: boolean;
    source?: 'builtin' | 'user';
    /** Whether this server requires authentication (API key / token) */
    authRequired?: boolean;
    /** URL where users can obtain the API key / token */
    authWebsite?: string;
}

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
    /** Enterprise enter: user has saved credentials server-side */
    authConfigured?: boolean;
    /** Enterprise enter: null = org catalog; set = personal server */
    ownerEmail?: string | null;
    source?: string;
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

type JsonRpcSuccess = {
    jsonrpc: '2.0';
    id: string | number | null;
    result: any;
};

type JsonRpcError = {
    jsonrpc: '2.0';
    id: string | number | null;
    error: { code: number; message: string };
};

export class MCPClient {
    onServerListCallback?: (servers: MCPServerInfo[]) => void;
    destroyed = false;
    isConnected = false;
    url: string;
    mcpEndpoint: string;
    options: {
        requestTimeout?: number;
        reconnectInterval?: number;
    };
    passthroughAuthHeaders: Record<string, string> = {};

    constructor(
        url: string,
        options: {
            requestTimeout?: number;
            reconnectInterval?: number;
        } = {}
    ) {
        this.url = this._normalizeGatewayUrl(url);
        this.mcpEndpoint = `${this.url}/mcp`;
        this.options = options;
    }

    async connect(): Promise<void> {
        if (this.destroyed) return;
        const servers = await this.listServers();
        this.isConnected = true;
        this.onServerListCallback?.(servers);
    }

    disconnect() {
        // Keep disconnect idempotent and reconnectable.
        // React StrictMode may run effect cleanup + re-run; marking destroyed here
        // would permanently block later connect() calls.
        this.isConnected = false;
    }

    onServerList(cb: (servers: MCPServerInfo[]) => void) {
        this.onServerListCallback = cb;
    }

    setPassthroughAuthHeaders(headers: Record<string, string>) {
        this.passthroughAuthHeaders = { ...(headers || {}) };
    }

    async listServers(): Promise<MCPServerInfo[]> {
        const result = await this._request('gateway/list_servers', undefined, undefined);
        return (result as any).servers ?? [];
    }

    async listTools(serverId: string, passthroughAuthHeaders?: Record<string, string>): Promise<MCPTool[]> {
        const result = await this._request(
            'gateway/list_tools',
            { serverId },
            serverId,
            passthroughAuthHeaders
        );
        const tools: any[] = (result as any)?.tools ?? [];
        return tools.map((t: any) => ({ ...t, serverId }));
    }

    async callTool(
        serverId: string,
        toolName: string,
        args: Record<string, unknown>,
        passthroughAuthHeaders?: Record<string, string>
    ): Promise<string> {
        const result = await this._request(
            'tools/call',
            { name: toolName, arguments: args },
            serverId,
            passthroughAuthHeaders
        );
        const content: Array<{ type: string; text?: string }> = (result as any).content ?? [];
        return content
            .filter((c) => c.type === 'text')
            .map((c) => c.text ?? '')
            .join('\n') || JSON.stringify(result);
    }

    private async _request(
        method: string,
        params: unknown,
        serverId: string | undefined,
        passthroughAuthHeaders?: Record<string, string>
    ): Promise<unknown> {
        const id = uuid();
        const message: Record<string, unknown> = { jsonrpc: '2.0', id, method };
        if (params !== undefined) message.params = params;
        if (serverId) message.serverId = serverId;

        const passthroughHeaders = this._toGatewayPassthroughHeaders({
            ...this.passthroughAuthHeaders,
            ...(passthroughAuthHeaders || {}),
        });
        const authHeaders = await authHeadersForGatewayUrl(this.url);
        const response = await this._fetchWithTimeout(this.mcpEndpoint, {
            method: 'POST',
            headers: {
                'content-type': 'application/json',
                accept: 'application/json',
                ...authHeaders,
                ...passthroughHeaders,
            },
            body: JSON.stringify(message),
        });

        if (!response.ok) {
            const text = await response.text();
            throw new Error(`MCP request "${method}" failed: HTTP ${response.status} ${text}`);
        }

        const payload = (await response.json()) as JsonRpcSuccess | JsonRpcError;
        if ((payload as JsonRpcError).error) {
            const err = payload as JsonRpcError;
            throw new Error(`MCP error ${err.error.code}: ${err.error.message}`);
        }
        return (payload as JsonRpcSuccess).result;
    }

    private async _fetchWithTimeout(input: RequestInfo | URL, init: RequestInit) {
        const controller = new AbortController();
        const timeoutMs = this.options.requestTimeout ?? 30_000;
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            return await fetch(input, { ...init, signal: controller.signal });
        } catch (e: any) {
            if (e?.name === 'AbortError') {
                throw new Error(`MCP request timed out after ${timeoutMs}ms`);
            }
            throw e;
        } finally {
            clearTimeout(timer);
        }
    }

    private _normalizeGatewayUrl(url: string) {
        const trimmed = (url || '').trim().replace(/\/+$/, '');
        if (trimmed.startsWith('ws://')) return `http://${trimmed.slice(5)}`;
        if (trimmed.startsWith('wss://')) return `https://${trimmed.slice(6)}`;
        return trimmed;
    }

    private _toGatewayPassthroughHeaders(authHeaders: Record<string, string>) {
        const result: Record<string, string> = {};
        for (const [name, value] of Object.entries(authHeaders || {})) {
            let key = (name || '').toLowerCase().trim();
            if (key === 'apikey' || key === 'x-apikey') {
                key = 'x-api-key';
            }
            if (!key || value === undefined || value === null) continue;
            result[`x-mcp-auth-${key}`] = String(value);
        }
        return result;
    }
}

/**
 * DirectMCPClient connects directly to a user-specified MCP server URL
 * without going through the gateway. Used for user-added servers.
 */
export class DirectMCPClient {
    private url: string;
    private authHeaders: Record<string, string> = {};
    private initialized = false;
    private proxyBaseUrl: string;

    constructor(url: string, proxyBaseUrl?: string) {
        this.url = url.replace(/\/+$/, '');
        this.proxyBaseUrl = (proxyBaseUrl || '').replace(/\/+$/, '');
    }

    setAuthHeaders(headers: Record<string, string>) {
        this.authHeaders = { ...(headers || {}) };
    }

    async initialize(): Promise<void> {
        if (this.initialized) return;
        await this._request('initialize', {
            protocolVersion: '2024-11-05',
            capabilities: { tools: {}, resources: {} },
            clientInfo: { name: 'mate-chat', version: '1.0.0' },
        });
        this.initialized = true;
    }

    async listTools(serverId: string): Promise<MCPTool[]> {
        await this.initialize();
        const result = await this._request('tools/list', {});
        const tools: any[] = result?.tools ?? [];
        return tools.map((t: any) => ({ ...t, serverId }));
    }

    async callTool(
        _serverId: string,
        toolName: string,
        args: Record<string, unknown>
    ): Promise<string> {
        await this.initialize();
        const result = await this._request('tools/call', {
            name: toolName,
            arguments: args,
        });
        const content: Array<{ type: string; text?: string }> = result?.content ?? [];
        return content
            .filter((c) => c.type === 'text')
            .map((c) => c.text ?? '')
            .join('\n') || JSON.stringify(result);
    }

    private async _request(method: string, params: unknown): Promise<any> {
        const id = uuid();
        const body = { jsonrpc: '2.0', id, method, params };

        if (this.proxyBaseUrl) {
            return this._requestViaProxy(body);
        }

        const headers: Record<string, string> = {
            'content-type': 'application/json',
            accept: 'application/json',
            ...this.authHeaders,
        };

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 30_000);
        try {
            const response = await fetch(this.url, {
                method: 'POST',
                headers,
                body: JSON.stringify(body),
                signal: controller.signal,
            });

            if (!response.ok) {
                const text = await response.text();
                throw new Error(`MCP request "${method}" failed: HTTP ${response.status} ${text}`);
            }

            const payload = await response.json();
            if (payload.error) {
                throw new Error(`MCP error ${payload.error.code}: ${payload.error.message}`);
            }
            return payload.result;
        } catch (e: any) {
            if (e?.name === 'AbortError') {
                throw new Error(`MCP request "${method}" timed out after 30s`);
            }
            throw e;
        } finally {
            clearTimeout(timer);
        }
    }

    private async _requestViaProxy(body: { jsonrpc: string; id: string; method: string; params: unknown }): Promise<any> {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 30_000);
        try {
            const token = await getToken();
            const response = await fetch(`${this.proxyBaseUrl}/api/mcp_proxy`, {
                method: 'POST',
                headers: {
                    'content-type': 'application/json',
                    'authorization': token ? `Bearer ${token}` : '',
                },
                body: JSON.stringify({
                    url: this.url,
                    body,
                    headers: {
                        'content-type': 'application/json',
                        accept: 'application/json, text/event-stream',
                        ...this.authHeaders,
                    },
                }),
                signal: controller.signal,
            });

            if (!response.ok) {
                const text = await response.text();
                throw new Error(`MCP proxy request failed: HTTP ${response.status} ${text}`);
            }

            const payload = await response.json();
            if (payload.error) {
                throw new Error(`MCP error ${payload.error.code}: ${payload.error.message}`);
            }
            return payload.result;
        } catch (e: any) {
            if (e?.name === 'AbortError') {
                throw new Error(`MCP proxy request timed out after 30s`);
            }
            throw e;
        } finally {
            clearTimeout(timer);
        }
    }
}
