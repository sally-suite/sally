import { spawn, ChildProcess } from 'child_process';
import path from 'path';
import fs from 'fs/promises';
import os from 'os';
import { v4 as uuidv4 } from 'uuid';
import config from './config';
import { syncUserServersToManager, initBuiltinServerAuthHeaders, getServerAuthHeaders } from './user-store';
import { initBuiltinServices, getBuiltinService, isBuiltinService } from '../../builtin-mcp/index';

const DEFAULT_TIMEOUT = 30000;
const PASSTHROUGH_ALLOWED_HEADERS = config.passthroughAuthHeaders;

export interface ServerConfig {
  id: string;
  name: string;
  description?: string;
  tag?: string;
  locale?: string | null;
  type?: 'stdio' | 'streamable-http' | 'builtin';
  command?: string;
  args?: string[];
  url?: string;
  env?: Record<string, string>;
  auth?: {
    headers?: Record<string, string>;
    envHeaders?: Record<string, string>;
  };
  authRequired?: boolean;
  authWebsite?: string;
  autoStart?: boolean;
  enabled?: boolean;
  initializeTimeout?: number;
}

interface PendingRequest {
  resolve: (value: any) => void;
  reject: (reason: any) => void;
  timeout: NodeJS.Timeout;
}

interface ServerEntry {
  config: ServerConfig;
  process: ChildProcess | null;
  status: 'stopped' | 'running' | 'error';
  capabilities: Record<string, any> | null;
  pending: Map<string, PendingRequest>;
  buffer: string;
}

interface ServerListItem {
  id: string;
  name: string;
  description?: string;
  tag: string;
  locale: string | null;
  type: string;
  status: string;
  capabilities: Record<string, any> | null;
  enabled?: boolean;
  authRequired?: boolean;
  authWebsite?: string;
}

/**
 * MCPServerManager
 * Manages both stdio-based and streamable-http MCP backends.
 */
class MCPServerManager {
  private servers: Map<string, ServerEntry> = new Map();

  /**
   * Register a new server config.
   */
  async register(config: ServerConfig): Promise<void> {
    if (this.servers.has(config.id)) {
      throw new Error(`Server "${config.id}" already registered`);
    }
    return this.registerOrUpdate(config);
  }

  /**
   * Register or update a server config in place.
   * If the server exists, it is stopped first and then replaced.
   */
  async registerOrUpdate(config: ServerConfig): Promise<void> {
    if (this.servers.has(config.id)) {
      this.stop(config.id);
      this.servers.delete(config.id);
    }

    const type = config.type || 'stdio';
    const entry: ServerEntry = {
      config: { ...config, type },
      process: null,
      status: 'stopped',
      capabilities: null,
      pending: new Map(),
      buffer: '',
    };

    this.servers.set(config.id, entry);

    if (config.autoStart) {
      try {
        await this.start(config.id);
      } catch (err: any) {
        // Keep server registered even if startup/initialize fails
        // (e.g. remote MCP requires user-provided API key later).
        entry.status = 'error';
        console.warn(`[manager] Server "${config.id}" registered but failed to auto-start: ${err.message}`);
      }
    }
  }

  /**
   * Remove a server from registry and stop it if running.
   */
  unregister(serverId: string): void {
    if (!this.servers.has(serverId)) {
      throw new Error(`Server "${serverId}" not registered`);
    }
    this.stop(serverId);
    this.servers.delete(serverId);
  }

  /**
   * Start a server.
   */
  async start(serverId: string, options: Record<string, any> = {}): Promise<void> {
    const entry = this.servers.get(serverId);
    if (!entry) throw new Error(`Server "${serverId}" not registered`);
    if (entry.status === 'running') return;

    const { type } = entry.config;
    if (type === 'stdio') {
      await this._startStdio(serverId, entry, options);
      return;
    }
    if (type === 'streamable-http') {
      await this._startStreamableHttp(serverId, entry, options);
      return;
    }
    if (type === 'builtin') {
      await this._startBuiltin(serverId, entry);
      return;
    }
    throw new Error(`Unsupported server type "${type}" for "${serverId}"`);
  }

  /**
   * Stop a server.
   */
  stop(serverId: string): void {
    const entry = this.servers.get(serverId);
    if (!entry) return;

    if (entry.config.type === 'stdio' && entry.process) {
      entry.process.kill();
      entry.process = null;
    }

    entry.status = 'stopped';
  }

  /**
   * Send a JSON-RPC request to a server.
   */
  async sendRequest(
    serverId: string,
    method: string,
    params: Record<string, any>,
    timeout: number = DEFAULT_TIMEOUT,
    options: Record<string, any> = {}
  ): Promise<any> {
    const entry = this.servers.get(serverId);
    if (!entry) throw new Error(`Server "${serverId}" not registered`);
    if (entry.status !== 'running') await this.start(serverId, options);

    if (entry.config.type === 'stdio') {
      return this._sendRequestToStdio(serverId, method, params, timeout);
    }
    if (entry.config.type === 'streamable-http') {
      return this._sendRequestToHttp(serverId, method, params, timeout, options);
    }
    if (entry.config.type === 'builtin') {
      return this._sendRequestToBuiltin(serverId, method, params, options);
    }
    throw new Error(`Unsupported server type "${entry.config.type}" for "${serverId}"`);
  }

  /**
   * List all registered servers.
   */
  listServers(): ServerListItem[] {
    return Array.from(this.servers.values()).map(({ config, status, capabilities }) => ({
      id: config.id,
      name: config.name,
      description: config.description,
      tag: config.tag || 'default',
      locale: config.locale || null,
      type: config.type || 'stdio',
      status,
      capabilities,
      enabled: config.enabled,
      authRequired: config.authRequired,
      authWebsite: config.authWebsite,
    }));
  }

  /**
   * Get the config of a specific server.
   */
  getServerConfig(serverId: string): ServerConfig | null {
    const entry = this.servers.get(serverId);
    if (!entry) return null;
    return { ...entry.config };
  }

  private async _startStdio(serverId: string, entry: ServerEntry, options: Record<string, any> = {}): Promise<void> {
    const { config } = entry;
    const cwd = path.resolve(__dirname, '..');
    console.log(`[manager] Starting stdio server "${serverId}": ${config.command} ${(config.args || []).join(' ')}`);

    const proc = spawn(config.command!, config.args || [], {
      cwd,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, ...(config.env || {}) },
    });

    proc.stderr?.on('data', (data: Buffer) => {
      console.error(`[${serverId}] stderr: ${data.toString().trim()}`);
    });

    proc.stdout?.on('data', (data: Buffer) => {
      entry.buffer += data.toString();
      const lines = entry.buffer.split('\n');
      entry.buffer = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          this._handleResponse(serverId, JSON.parse(trimmed));
        } catch (_err) {
          console.error(`[${serverId}] Failed to parse message: ${trimmed}`);
        }
      }
    });

    proc.on('exit', (code) => {
      console.log(`[manager] Server "${serverId}" exited with code ${code}`);
      entry.status = 'stopped';
      entry.process = null;
      Array.from(entry.pending.values()).forEach((req) => {
        clearTimeout(req.timeout);
        req.reject(new Error(`Server "${serverId}" exited`));
      });
      entry.pending.clear();
    });

    proc.on('error', (err) => {
      console.error(`[manager] Server "${serverId}" error: ${err.message}`);
      entry.status = 'error';
    });

    entry.process = proc;
    entry.status = 'running';

    await this._initializeServer(serverId, options);
    this._sendNotificationToStdio(serverId, 'notifications/initialized', {});
  }

  private async _startStreamableHttp(serverId: string, entry: ServerEntry, options: Record<string, any> = {}): Promise<void> {
    const { config } = entry;
    if (!config.url) throw new Error(`Server "${serverId}" (streamable-http) requires "url"`);
    entry.status = 'running';
    await this._initializeServer(serverId, options);
  }

  private async _startBuiltin(serverId: string, entry: ServerEntry): Promise<void> {
    // Ensure builtin services are initialized
    initBuiltinServices();
    // Verify the builtin service exists
    if (!isBuiltinService(serverId)) {
      throw new Error(`Builtin MCP service "${serverId}" not found in registry`);
    }
    entry.status = 'running';
    const service = getBuiltinService(serverId)!;
    entry.capabilities = {
      tools: { listChanged: true },
    };
    console.log(`[manager] Builtin server "${serverId}" started. Type: builtin`);
  }

  private async _initializeServer(serverId: string, options: Record<string, any> = {}): Promise<void> {
    const entry = this.servers.get(serverId);
    if (!entry) return;
    const timeout = entry.config.initializeTimeout || DEFAULT_TIMEOUT;

    try {
      const result = await this.sendRequest(serverId, 'initialize', {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {}, resources: {} },
        clientInfo: { name: 'mcp-gateway', version: '1.1.0' },
      }, timeout, options);
      entry.capabilities = result.capabilities || {};
      console.log(`[manager] Server "${serverId}" initialized. Type: ${entry.config.type}`);
    } catch (err: any) {
      entry.status = 'error';
      throw new Error(`Failed to initialize server "${serverId}": ${err.message}`);
    }
  }

  private _sendRequestToStdio(serverId: string, method: string, params: Record<string, any>, timeout: number = DEFAULT_TIMEOUT): Promise<any> {
    const entry = this.servers.get(serverId);
    if (!entry) throw new Error(`Server "${serverId}" not registered`);
    const id = uuidv4();
    const message = { jsonrpc: '2.0', id, method, params };

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        entry!.pending.delete(id);
        reject(new Error(`Request "${method}" to "${serverId}" timed out`));
      }, timeout);

      entry!.pending.set(id, { resolve, reject, timeout: timer });
      entry!.process!.stdin!.write(JSON.stringify(message) + '\n');
    });
  }

  private async _sendRequestToHttp(
    serverId: string,
    method: string,
    params: Record<string, any>,
    timeout: number = DEFAULT_TIMEOUT,
    options: Record<string, any> = {}
  ): Promise<any> {
    const entry = this.servers.get(serverId);
    if (!entry) throw new Error(`Server "${serverId}" not registered`);
    const id = uuidv4();
    const body = { jsonrpc: '2.0', id, method, params };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    const passthrough = this._sanitizePassthroughHeaders(options.passthroughAuthHeaders);

    try {
      const response = await fetch(entry.config.url!, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
          ...this._buildAuthHeaders(entry.config),
          ...passthrough,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(`HTTP ${response.status}: ${text.slice(0, 300)}`);
      }

      const contentType = String(response.headers.get('content-type') || '').toLowerCase();
      const payload = contentType.includes('text/event-stream')
        ? await this._readJsonRpcFromSse(response, id)
        : await response.json();
      if (!payload || payload.jsonrpc !== '2.0') {
        throw new Error('Invalid JSON-RPC response from remote server');
      }
      if (payload.error) {
        throw new Error(`MCP error ${payload.error.code}: ${payload.error.message}`);
      }
      return payload.result;
    } catch (err: any) {
      if (err.name === 'AbortError') {
        throw new Error(`Request "${method}" to "${serverId}" timed out`);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  private async _sendRequestToBuiltin(
    serverId: string,
    method: string,
    params: Record<string, any>,
    options: Record<string, any> = {}
  ): Promise<any> {
    const entry = this.servers.get(serverId);
    const service = getBuiltinService(serverId);
    if (!service) {
      throw new Error(`Builtin MCP service "${serverId}" not found`);
    }

    if (method === 'initialize') {
      return {
        protocolVersion: '2024-11-05',
        capabilities: { tools: { listChanged: true } },
        serverInfo: { name: service.name, version: '1.0.0' },
      };
    }

    if (method === 'tools/list') {
      return { tools: service.tools };
    }

    if (method === 'tools/call') {
      const toolName = params?.name;
      const toolArgs = params?.arguments || {};
      // Pass config.env to builtin services so they can read credentials from config.json,
      // plus the per-call user context (email / projectId) resolved from the HTTP layer.
      // authHeaders merges config auth (headers/envHeaders) with the credentials the user
      // saved from the connectors UI (persisted in mcp-auth-headers.json), so builtin
      // services can use per-user API keys just like streamable-http servers.
      const env = entry?.config?.env;
      const ctx = {
        email: options.userEmail,
        projectId: options.projectId,
        authHeaders: entry ? this._buildAuthHeaders(entry.config) : {},
      };
      return await service.handleToolCall(toolName, toolArgs, env, ctx);
    }

    throw new Error(`Unsupported method "${method}" for builtin server "${serverId}"`);
  }

  private _buildAuthHeaders(config: ServerConfig): Record<string, string> {
    const headers: Record<string, string> = { ...(config.auth?.headers || {}) };
    const envHeaders = config.auth?.envHeaders || {};
    for (const [headerName, envName] of Object.entries(envHeaders)) {
      if (!envName) continue;
      const value = process.env[envName];
      if (value) headers[headerName] = value;
    }
    return headers;
  }

  private _sanitizePassthroughHeaders(headers: Record<string, string> | undefined): Record<string, string> {
    if (!headers || typeof headers !== 'object') return {};
    const allowed = new Set(PASSTHROUGH_ALLOWED_HEADERS);
    const sanitized: Record<string, string> = {};
    for (const [rawName, rawValue] of Object.entries(headers)) {
      const originalName = String(rawName || '').trim().toLowerCase();
      let name = originalName;
      // Be tolerant to common API key header aliases from UI/config.
      if (name === 'apikey' || name === 'x-apikey') {
        name = 'x-api-key';
      }
      if (!name || (!allowed.has(name) && !allowed.has(originalName))) continue;
      if (rawValue === undefined || rawValue === null) continue;
      sanitized[name] = String(rawValue);
    }
    return sanitized;
  }

  private async _readJsonRpcFromSse(response: Response, requestId: string): Promise<any> {
    const text = await response.text();
    const events = text.split('\n\n');

    for (const eventBlock of events) {
      const lines = eventBlock.split('\n');
      const dataLines = lines
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trim())
        .filter(Boolean);

      if (dataLines.length === 0) continue;
      const dataText = dataLines.join('\n');
      if (dataText === '[DONE]') continue;

      try {
        const parsed = JSON.parse(dataText);
        if (!parsed || parsed.jsonrpc !== '2.0') continue;
        if (parsed.id !== undefined && parsed.id !== null && String(parsed.id) !== String(requestId)) {
          continue;
        }
        return parsed;
      } catch (_err) {
        // ignore non-JSON data frames
      }
    }

    throw new Error(`Invalid SSE JSON-RPC response: ${text.slice(0, 300)}`);
  }

  private _sendNotificationToStdio(serverId: string, method: string, params: Record<string, any>): void {
    const entry = this.servers.get(serverId);
    if (!entry || !entry.process) return;
    entry.process.stdin!.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n');
  }

  private _handleResponse(serverId: string, msg: any): void {
    const entry = this.servers.get(serverId);
    if (!entry) return;
    if (msg.id === undefined || msg.id === null) return;

    const pending = entry.pending.get(msg.id);
    if (!pending) return;

    clearTimeout(pending.timeout);
    entry.pending.delete(msg.id);

    if (msg.error) {
      pending.reject(new Error(`MCP error ${msg.error.code}: ${msg.error.message}`));
    } else {
      pending.resolve(msg.result);
    }
  }
}

/**
 * Path to the MCP config file in the user's Sally data directory.
 * Seed files are synced to ~/.Sally/, so config lives at ~/.Sally/config/mcp.json.
 */
const MCP_CONFIG_PATH = path.join(os.homedir(), '.Sally', 'config', 'mcp.json');

/**
 * Load the MCP server config from the Sally user directory.
 * Falls back to the original config.json path if the file doesn't exist.
 */
async function loadMCPConfig(): Promise<{ servers: any[] }> {
  try {
    await fs.access(MCP_CONFIG_PATH);
    const raw = await fs.readFile(MCP_CONFIG_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.servers)) {
      return parsed;
    }
    console.warn(`[manager] Invalid mcp.json format at ${MCP_CONFIG_PATH}; expected { servers: [] }`);
  } catch (err: any) {
    if (err.code === 'ENOENT') {
      console.warn(`[manager] MCP config not found at ${MCP_CONFIG_PATH}, will not load builtin servers`);
    } else {
      console.warn(`[manager] Failed to read MCP config from ${MCP_CONFIG_PATH}: ${err.message}`);
    }
  }
  return { servers: [] };
}

/**
 * Load builtin servers from config and register them with the manager.
 */
async function loadBuiltinServers(): Promise<void> {
  if (config.disableAutoRegister) {
    console.log('[manager] Auto register disabled by MCP_DISABLE_AUTO_REGISTER=true');
    return;
  }

  const { servers } = await loadMCPConfig();
  if (!Array.isArray(servers) || servers.length === 0) {
    console.warn('[manager] No MCP servers found in config');
    return;
  }

  // Initialize builtin server auth headers from config into the auth headers store
  try {
    await initBuiltinServerAuthHeaders();
  } catch (err: any) {
    console.warn('[manager] Failed to init builtin server auth headers:', err.message);
  }

  const manager = getManager();
  for (const svConfig of servers) {
    if (svConfig.enabled !== false) {
      try {
        // Merge persisted auth headers from mcp-auth-headers.json
        const persistedHeaders = await getServerAuthHeaders(svConfig.id);
        const mergedConfig = { ...svConfig };
        if (Object.keys(persistedHeaders).length > 0) {
          mergedConfig.auth = {
            ...(mergedConfig.auth || {}),
            headers: {
              ...(mergedConfig.auth?.headers || {}),
              ...persistedHeaders,
            },
          };
        }
        await manager.register(mergedConfig);
      } catch (err: any) {
        console.warn(`[manager] Failed to register server "${svConfig.id}": ${err.message}`);
      }
    }
  }
  console.log(`[manager] Registered ${servers.length} builtin server(s) from config`);
}

// Global singleton for Next.js hot-reload compatibility
declare global {
  // eslint-disable-next-line no-var
  var __mcpManager: MCPServerManager | undefined;
  // eslint-disable-next-line no-var
  var __mcpConfigLoaded: boolean | undefined;
}

function getManager(): MCPServerManager {
  if (!global.__mcpManager) {
    global.__mcpManager = new MCPServerManager();
  }
  // Load builtin servers from config.json on first access (lazy init)
  if (!global.__mcpConfigLoaded) {
    global.__mcpConfigLoaded = true;
    loadBuiltinServers().catch((err) => {
      console.error('[manager] Failed to load builtin server config:', err);
    });
    // Also sync user-added servers from ~/.Sally/mcp-user-servers.json
    syncUserServersToManager().catch((err) => {
      console.error('[manager] Failed to sync user servers:', err);
    });
  }
  return global.__mcpManager;
}

export { MCPServerManager, getManager };
export default getManager;