import path from 'path';
import {
  loadMcpTemplate,
  substituteSecrets,
  connectorServerId,
} from './adapter';
import { getConnectorDetail } from './catalog';
import {
  getConnectorSecrets,
  isConnectorEnabled,
  setConnectorAuthStatus,
  setConnectorEnabled,
  setConnectorSecrets,
} from './user-state';
import { connectorDir } from './paths';

function secretsComplete(secrets: Record<string, string>, requiredKeys: string[]): boolean {
  if (requiredKeys.length === 0) return true;
  return requiredKeys.every((k) => String(secrets[k] || '').trim());
}

export function assertEnterpriseCanEnable(detail: Awaited<ReturnType<typeof getConnectorDetail>>): void {
  if (!detail) throw new Error('Connector not found');
  if (detail.runtime === 'desk_client_only' || detail.authKind === 'cli_delegate') {
    throw new Error(
      'This connector requires the Sally desktop client (CLI/local MCP is not supported on the server).'
    );
  }
}

/** Resolved URL + headers for per-user virtual HTTP MCP (no global manager registration). */
export async function buildResolvedHttpConfig(
  connectorId: string,
  userEmail: string
): Promise<{ url: string; headers: Record<string, string>; timeout?: number } | null> {
  const detail = await getConnectorDetail(connectorId, undefined, userEmail);
  if (!detail || detail.runtime === 'desk_client_only') return null;

  const { template } = await loadMcpTemplate(connectorId);
  if (!template || template.type === 'stdio') return null;

  const secrets = await getConnectorSecrets(connectorId, userEmail);
  const url = substituteSecrets(template.url || '', secrets);
  if (!url || url.includes('${')) {
    return { url: '', headers: {}, timeout: template.timeout };
  }

  return {
    url,
    headers: {},
    timeout: template.timeout,
  };
}

export async function enableMarketplaceConnector(connectorId: string, userEmail: string): Promise<void> {
  try {
    await import('fs/promises').then((fs) => fs.access(connectorDir(connectorId)));
  } catch {
    throw new Error(`Connector "${connectorId}" not found in marketplace`);
  }
  const detail = await getConnectorDetail(connectorId, undefined, userEmail);
  assertEnterpriseCanEnable(detail);
  await setConnectorEnabled(connectorId, true, userEmail);

  const secrets = await getConnectorSecrets(connectorId, userEmail);
  const requiredKeys =
    detail?.tokenSchema?.fields?.filter((f) => f.required !== false).map((f) => f.key) || [];
  if (detail?.authKind === 'static_token' && !secretsComplete(secrets, requiredKeys)) {
    await setConnectorAuthStatus(connectorId, 'disconnected', userEmail);
  } else if (detail?.authKind === 'server_side' || detail?.authKind === 'none') {
    await setConnectorAuthStatus(connectorId, 'connected', userEmail);
  } else if (detail?.authKind === 'static_token') {
    await setConnectorAuthStatus(connectorId, 'connected', userEmail);
  }
}

export async function disableMarketplaceConnector(connectorId: string, userEmail: string): Promise<void> {
  await setConnectorEnabled(connectorId, false, userEmail);
}

export async function saveMarketplaceCredentials(
  connectorId: string,
  secrets: Record<string, string>,
  userEmail: string
): Promise<void> {
  const sanitized: Record<string, string> = {};
  for (const [k, v] of Object.entries(secrets || {})) {
    if (v !== undefined && v !== null) sanitized[k] = String(v);
  }
  await setConnectorSecrets(connectorId, sanitized, userEmail);
  if (await isConnectorEnabled(connectorId, userEmail)) {
    const detail = await getConnectorDetail(connectorId, undefined, userEmail);
    const requiredKeys =
      detail?.tokenSchema?.fields?.filter((f) => f.required !== false).map((f) => f.key) || [];
    if (detail?.authKind === 'static_token' && secretsComplete(sanitized, requiredKeys)) {
      await setConnectorAuthStatus(connectorId, 'connected', userEmail);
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

/** Enterprise: marketplace connectors are virtual — no global manager sync. */
export async function syncAllEnabledConnectors(): Promise<void> {
  return;
}