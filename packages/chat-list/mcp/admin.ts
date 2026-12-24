export type MCPTransportType = 'stdio' | 'streamable-http';

export interface MCPAuthConfig {
    headers?: Record<string, string>;
    envHeaders?: Record<string, string>;
}

export interface MCPServerRuntimeConfig {
    id: string;
    name: string;
    description?: string;
    tag?: string;
    type: MCPTransportType;
    enabled?: boolean;
    autoStart?: boolean;
    command?: string;
    args?: string[];
    url?: string;
    auth?: MCPAuthConfig;
}

export interface MCPServerRecord {
    id: string;
    name: string;
    description?: string;
    tag?: string;
    type?: MCPTransportType | string;
    status: 'running' | 'stopped' | 'error' | 'connected' | 'disconnected';
    enabled?: boolean;
    config?: MCPServerRuntimeConfig;
}

/**
 * MCPAdminClient
 * Browser-side helper for calling your own backend proxy API.
 * Recommended: backend should authenticate user/session and then call mcp-server /admin endpoints.
 */
export class MCPAdminClient {
    private readonly baseUrl: string;

    constructor(baseUrl = '/api/mcp-admin') {
        this.baseUrl = baseUrl;
    }

    async listServers(): Promise<MCPServerRecord[]> {
        const payload = await this.request<{ servers: MCPServerRecord[] }>('/servers', { method: 'GET' });
        return payload.servers ?? [];
    }

    async registerServer(config: MCPServerRuntimeConfig) {
        return this.request('/servers/register', {
            method: 'POST',
            body: JSON.stringify({ config }),
        });
    }

    async unregisterServer(serverId: string) {
        return this.request('/servers/unregister', {
            method: 'POST',
            body: JSON.stringify({ serverId }),
        });
    }

    async startServer(serverId: string) {
        return this.request('/servers/start', {
            method: 'POST',
            body: JSON.stringify({ serverId }),
        });
    }

    async stopServer(serverId: string) {
        return this.request('/servers/stop', {
            method: 'POST',
            body: JSON.stringify({ serverId }),
        });
    }

    private async request<T = any>(path: string, init: RequestInit): Promise<T> {
        const res = await fetch(`${this.baseUrl}${path}`, {
            ...init,
            headers: {
                'content-type': 'application/json',
                ...(init.headers || {}),
            },
        });
        if (!res.ok) {
            const text = await res.text();
            throw new Error(`MCP admin request failed: ${res.status} ${text}`);
        }
        return (await res.json()) as T;
    }
}
