import path from 'path';
import { getManager } from '../../lib/mcp-gateway/manager';
import type { ServerConfig } from '../../lib/mcp-gateway/manager';
import { setServerAuthHeaders } from '../../lib/mcp-gateway/user-store';
import {
  loadMcpTemplate,
  substituteSecrets,
  connectorServerId,
} from './adapter';
import { getConnectorDetail } from './catalog';
import {
  getConnectorSecrets,
  isConnectorEnabled,
  listEnabledConnectorIds,
  setConnectorAuthStatus,
  setConnectorEnabled,
  setConnectorSecrets,
} from './user-state';
import { connectorDir } from './paths';

function secretsComplete(
  secrets: Record<string, string>,
  requiredKeys: string[]
): boolean {
  if (requiredKeys.length === 0) return true;
  return requiredKeys.every((k) => String(secrets[k] || '').trim());
}

export async function buildServerConfig(connectorId: string): Promise<ServerConfig | null> {
  const detail = await getConnectorDetail(connectorId);
  if (!detail) return null;

  const { template } = await loadMcpTemplate(connectorId);
  if (!template) return null;

  const secrets = await getConnectorSecrets(connectorId);
  const requiredKeys =
    detail.tokenSchema?.fields?.filter((f) => f.required !== false).map((f) => f.key) || [];

  const serverId = connectorServerId(connectorId);
  const tag = 'Marketplace';

  if (template.type === 'stdio') {
    if (!template.command) return null;
    return {
      id: serverId,
      name: detail.name,
      description: detail.description?.slice(0, 500),
      tag,
      type: 'stdio',
      command: template.command,
      args: template.args,
      autoStart: true,
      enabled: true,
      authRequired: detail.authRequired,
      authWebsite: detail.authWebsite,
    };
  }

  const url = substituteSecrets(template.url || '', secrets);
  if (!url) return null;

  return {
    id: serverId,
    name: detail.name,
    description: detail.description?.slice(0, 500),
    tag,
    type: 'streamable-http',
    url,
    authRequired: detail.authRequired,
    authWebsite: detail.authWebsite,
    autoStart: true,
    enabled: true,
    initializeTimeout: template.timeout,
  };
}

export async function syncConnectorToManager(connectorId: string): Promise<void> {
  const config = await buildServerConfig(connectorId);
  if (!config) {
    throw new Error(`Connector "${connectorId}" has no valid MCP template`);
  }
  const detail = await getConnectorDetail(connectorId);
  const secrets = await getConnectorSecrets(connectorId);
  const requiredKeys =
    detail?.tokenSchema?.fields?.filter((f) => f.required !== false).map((f) => f.key) || [];

  const manager = getManager();
  const needsSecrets = detail?.authKind === 'static_token' && !secretsComplete(secrets, requiredKeys);
  if (needsSecrets) {
    config.autoStart = false;
    await setConnectorAuthStatus(connectorId, 'disconnected');
  }
  await manager.registerOrUpdate(config);

  if (detail?.authKind === 'cli_delegate') {
    await setConnectorAuthStatus(connectorId, 'pending');
    return;
  }

  if (detail?.authKind === 'static_token' && secretsComplete(secrets, requiredKeys)) {
    await setConnectorAuthStatus(connectorId, 'connected');
  } else if (detail?.authKind === 'server_side' || detail?.authKind === 'none') {
    await setConnectorAuthStatus(connectorId, 'connected');
  }

  await setServerAuthHeaders(config.id, {});
}

export async function unsyncConnectorFromManager(connectorId: string): Promise<void> {
  const serverId = connectorServerId(connectorId);
  const manager = getManager();
  try {
    manager.unregister(serverId);
  } catch {
    /* not registered */
  }
}

export async function enableMarketplaceConnector(connectorId: string): Promise<void> {
  try {
    await import('fs/promises').then((fs) => fs.access(connectorDir(connectorId)));
  } catch {
    throw new Error(`Connector "${connectorId}" not found in marketplace`);
  }
  const detail = await getConnectorDetail(connectorId);
  if (detail?.runtime === 'desk_client_only' && detail.authKind !== 'cli_delegate') {
    // stdio — still allowed on desk
  }
  await setConnectorEnabled(connectorId, true);
  await syncConnectorToManager(connectorId);
}

export async function disableMarketplaceConnector(connectorId: string): Promise<void> {
  await unsyncConnectorFromManager(connectorId);
  await setConnectorEnabled(connectorId, false);
}

export async function saveMarketplaceCredentials(
  connectorId: string,
  secrets: Record<string, string>
): Promise<void> {
  const sanitized: Record<string, string> = {};
  for (const [k, v] of Object.entries(secrets || {})) {
    if (v !== undefined && v !== null) sanitized[k] = String(v);
  }
  await setConnectorSecrets(connectorId, sanitized);
  if (isConnectorEnabled(connectorId)) {
    await syncConnectorToManager(connectorId);
  }
}

/** Re-register all enabled connectors after desk server start. */
export async function syncAllEnabledConnectors(): Promise<void> {
  const ids = await listEnabledConnectorIds();
  for (const id of ids) {
    try {
      await syncConnectorToManager(id);
    } catch (err: any) {
      console.warn(`[mcp-connectors] Failed to sync "${id}":`, err.message);
    }
  }
}

export async function getConnectorIconPath(connectorId: string): Promise<string | null> {
  const fs = await import('fs/promises');
  const root = path.dirname(path.dirname(connectorDir(connectorId)));
  const candidates = [
    path.join(root, 'icons', `${connectorId}.png`),
    path.join(root, 'icons', `${connectorId}.svg`),
    path.join(root, 'icons', connectorId, 'icon.png'),
    path.join(root, 'icons', connectorId, 'icon.svg'),
  ];
  for (const p of candidates) {
    try {
      await fs.access(p);
      return p;
    } catch {
      /* try next */
    }
  }
  return null;
}