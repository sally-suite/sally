import fs from 'fs/promises';
import path from 'path';
import type {
  CatalogConnectorMeta,
  ConnectorAuthKind,
  ConnectorRuntime,
  McpTemplate,
  TokenSchema,
} from './types';
import { connectorDir, connectorServerId } from './paths';

function normalizeHttpType(raw: string | undefined): 'stdio' | 'streamable-http' {
  const t = (raw || '').toLowerCase();
  if (t === 'stdio') return 'stdio';
  if (t === 'streamablehttp' || t === 'streamable-http' || t === 'http') return 'streamable-http';
  return 'streamable-http';
}

export function deriveAuthKind(meta: CatalogConnectorMeta | null, opts: {
  hasTokenSchema: boolean;
  preAuthCli: boolean;
  mcpType: string;
}): ConnectorAuthKind {
  if (opts.preAuthCli) return 'cli_delegate';
  if (opts.hasTokenSchema) return 'static_token';
  const mode = (meta?.auth_mode || '').toLowerCase();
  if (mode === 'oauth') return 'oauth_code';
  if (mode === 'server-side') return 'server_side';
  if (mode === 'token') return 'static_token';
  if (mode === 'mcp') return 'remote_mcp_oauth';
  return 'none';
}

export function deriveRuntime(template: McpTemplate | null, authKind: ConnectorAuthKind): ConnectorRuntime {
  if (authKind === 'cli_delegate' || template?.type === 'stdio') return 'desk_client_only';
  return 'streamable_http';
}

async function readJsonIfExists<T>(filePath: string): Promise<T | null> {
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** Parse Workbuddy connectors/<id>/mcp.json */
export async function loadMcpTemplate(connectorId: string): Promise<{
  template: McpTemplate | null;
  preAuthCli: boolean;
}> {
  const base = connectorDir(connectorId);
  const mcpPath = path.join(base, 'mcp.json');
  const parsed = await readJsonIfExists<{ preAuth?: string; mcpServers?: Record<string, any> }>(mcpPath);
  if (!parsed?.mcpServers) return { template: null, preAuthCli: parsed?.preAuth === 'cli' };

  const preAuthCli = parsed.preAuth === 'cli';
  const firstKey = Object.keys(parsed.mcpServers)[0];
  const entry = firstKey ? parsed.mcpServers[firstKey] : null;
  if (!entry || typeof entry !== 'object') return { template: null, preAuthCli };

  const type = normalizeHttpType(entry.type);
  const template: McpTemplate = {
    type,
    url: entry.url,
    command: entry.command,
    args: Array.isArray(entry.args) ? entry.args : undefined,
    timeout: typeof entry.timeout === 'number' ? entry.timeout : undefined,
  };
  return { template, preAuthCli };
}

export async function loadTokenSchema(connectorId: string): Promise<TokenSchema | null> {
  return readJsonIfExists<TokenSchema>(path.join(connectorDir(connectorId), 'token-schema.json'));
}

export async function hasCliManifest(connectorId: string): Promise<boolean> {
  try {
    await fs.access(path.join(connectorDir(connectorId), 'cli.json'));
    return true;
  } catch {
    return false;
  }
}

export function substituteSecrets(text: string, secrets: Record<string, string>): string {
  if (!text) return text;
  return text.replace(/\$\{([^}]+)\}/g, (_match, key: string) => {
    const value = secrets[key.trim()];
    return value !== undefined && value !== null ? String(value) : '';
  });
}

export function pickDisplayName(meta: CatalogConnectorMeta, locale?: string): string {
  const zh = locale?.startsWith('zh');
  if (zh && meta.name) return meta.name;
  return meta.name_en || meta.name || meta.source;
}

export function pickDescription(meta: CatalogConnectorMeta, locale?: string): string {
  const zh = locale?.startsWith('zh');
  if (zh && meta.description_zh) return meta.description_zh;
  if (!zh && meta.description_en) return meta.description_en;
  return meta.description || meta.description_zh || meta.description_en || '';
}

export { connectorServerId };