import fs from 'fs/promises';
import path from 'path';
import {
  deriveAuthKind,
  deriveRuntime,
  hasCliManifest,
  loadMcpTemplate,
  loadTokenSchema,
  pickDescription,
  pickDisplayName,
  connectorServerId,
} from './adapter';
import type { CatalogConnectorMeta, ConnectorDetail } from './types';
import { connectorDir, connectorsIndexPath } from './paths';
import { getConnectorAuthStatus, isConnectorEnabled } from './user-state';

let cachedIndex: CatalogConnectorMeta[] | null = null;
let cachedIndexMtime = 0;

async function loadCatalogIndex(): Promise<CatalogConnectorMeta[]> {
  const indexPath = connectorsIndexPath();
  try {
    const stat = await fs.stat(indexPath);
    if (cachedIndex && stat.mtimeMs === cachedIndexMtime) {
      return cachedIndex;
    }
    const raw = await fs.readFile(indexPath, 'utf-8');
    const parsed = JSON.parse(raw) as { connectors?: CatalogConnectorMeta[] };
    const list = Array.isArray(parsed.connectors) ? parsed.connectors : [];
    cachedIndex = list.map((c) => ({
      ...c,
      id: c.source || (c as any).id || '',
    })).filter((c) => c.id);
    cachedIndexMtime = stat.mtimeMs;
    return cachedIndex;
  } catch {
    return [];
  }
}

export async function isMarketplaceAvailable(): Promise<boolean> {
  try {
    await fs.access(connectorsIndexPath());
    return true;
  } catch {
    return false;
  }
}

export interface ListConnectorsOptions {
  q?: string;
  offset?: number;
  limit?: number;
  locale?: string;
  userEmail?: string;
}

export async function listConnectors(options: ListConnectorsOptions = {}) {
  const { q = '', offset = 0, limit = 40, locale, userEmail } = options;
  const index = await loadCatalogIndex();
  const query = q.trim().toLowerCase();
  let filtered = index;
  if (query) {
    filtered = index.filter((c) => {
      const hay = [
        c.source,
        c.name,
        c.name_en,
        c.description,
        c.description_zh,
        c.description_en,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(query);
    });
  }
  const slice = filtered.slice(offset, offset + Math.min(limit, 100));
  const items = await Promise.all(
    slice.map(async (c) => ({
      id: c.source,
      name: pickDisplayName(c, locale),
      description: pickDescription(c, locale).slice(0, 280),
      auth_mode: c.auth_mode,
      enabled: userEmail ? await isConnectorEnabled(c.source, userEmail) : false,
      iconUrl: `/api/mcp-marketplace/connectors/${encodeURIComponent(c.source)}/icon`,
    }))
  );
  return {
    total: filtered.length,
    offset,
    limit,
    items,
  };
}

export async function getConnectorDetail(
  connectorId: string,
  locale?: string,
  userEmail?: string
): Promise<ConnectorDetail | null> {
  const index = await loadCatalogIndex();
  const meta = index.find((c) => c.source === connectorId || (c as any).id === connectorId);
  if (!meta) {
    try {
      await fs.access(connectorDir(connectorId));
    } catch {
      return null;
    }
  }
  const baseMeta: CatalogConnectorMeta = meta || {
    id: connectorId,
    source: connectorId,
    name: connectorId,
  };
  const [{ template, preAuthCli }, tokenSchema, hasCli] = await Promise.all([
    loadMcpTemplate(connectorId),
    loadTokenSchema(connectorId),
    hasCliManifest(connectorId),
  ]);
  const hasTokenSchema = !!tokenSchema?.fields?.length;
  const authKind = deriveAuthKind(baseMeta, {
    hasTokenSchema,
    preAuthCli,
    mcpType: template?.type || 'streamable-http',
  });
  const runtime = deriveRuntime(template, authKind);
  const authRequired = authKind === 'static_token' || authKind === 'oauth_code' || authKind === 'cli_delegate';
  return {
    ...baseMeta,
    id: connectorId,
    marketplaceAvailable: true,
    runtime,
    authKind,
    authRequired,
    authWebsite: tokenSchema?.docUrl,
    hasCli: hasCli || preAuthCli,
    tokenSchema: tokenSchema || undefined,
    serverId: connectorServerId(connectorId),
    enabled: userEmail ? await isConnectorEnabled(connectorId, userEmail) : false,
    authStatus: userEmail ? await getConnectorAuthStatus(connectorId, userEmail) : 'disconnected',
    serverEnableAllowed: runtime !== 'desk_client_only' && authKind !== 'cli_delegate',
    name: pickDisplayName(baseMeta, locale),
    description: pickDescription(baseMeta, locale),
  };
}