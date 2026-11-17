import fs from 'fs';
import os from 'os';
import path from 'path';
import { CONNECTORS_MARKETPLACE_DIR, MARKETPLACE_STATE_DIR } from '../../constants/paths';

/** Same relative name as Desk: `{DATA_DIR}/connectors-marketplace` */
export const BUNDLED_MARKETPLACE_SEGMENTS = ['connectors-marketplace'] as const;

const WORKBUDDY_MARKETPLACE = path.join(os.homedir(), '.workbuddy', 'connectors-marketplace');

function existsDir(dir: string): boolean {
  try {
    return fs.statSync(dir).isDirectory();
  } catch {
    return false;
  }
}

function hasCatalogIndex(root: string): boolean {
  return fs.existsSync(path.join(root, '.codebuddy-connector', 'connectors.json'));
}

/** Bundled catalog locations (runtime DATA_DIR + build-time seed fallbacks). */
export function bundledMarketplaceCandidates(): string[] {
  const candidates = [
    CONNECTORS_MARKETPLACE_DIR,
    path.join(process.cwd(), 'data', 'connectors-marketplace'),
    path.join(process.cwd(), 'server', 'data', 'connectors-marketplace'),
    path.join(__dirname, '..', '..', 'seed', 'connectors-marketplace'),
    path.join(__dirname, '..', '..', '..', 'seed', 'connectors-marketplace'),
  ];
  return [...new Set(candidates.map((p) => path.resolve(p)))];
}

export function resolveMarketplaceRoot(): string {
  const fromEnv = (process.env.CONNECTORS_MARKETPLACE_PATH || '').trim();
  if (fromEnv) {
    const resolved = path.resolve(fromEnv);
    if (existsDir(resolved)) return resolved;
  }
  for (const candidate of bundledMarketplaceCandidates()) {
    if (existsDir(candidate) && hasCatalogIndex(candidate)) {
      return candidate;
    }
  }
  if (existsDir(WORKBUDDY_MARKETPLACE) && hasCatalogIndex(WORKBUDDY_MARKETPLACE)) {
    return WORKBUDDY_MARKETPLACE;
  }
  return fromEnv ? path.resolve(fromEnv) : CONNECTORS_MARKETPLACE_DIR;
}

export function connectorsIndexPath(): string {
  return path.join(resolveMarketplaceRoot(), '.codebuddy-connector', 'connectors.json');
}

export function connectorDir(connectorId: string): string {
  return path.join(resolveMarketplaceRoot(), 'connectors', connectorId);
}

export function connectorServerId(connectorId: string): string {
  return `connector:${connectorId}`;
}