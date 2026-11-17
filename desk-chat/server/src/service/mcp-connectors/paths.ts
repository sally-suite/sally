import fs from 'fs';
import os from 'os';
import path from 'path';

const DEFAULT_MARKETPLACE = path.join(os.homedir(), '.workbuddy', 'connectors-marketplace');

export function resolveMarketplaceRoot(): string {
  const fromEnv = (process.env.CONNECTORS_MARKETPLACE_PATH || '').trim();
  if (fromEnv && fs.existsSync(fromEnv)) return path.resolve(fromEnv);
  if (fs.existsSync(DEFAULT_MARKETPLACE)) return DEFAULT_MARKETPLACE;
  return fromEnv || DEFAULT_MARKETPLACE;
}

export function connectorsIndexPath(): string {
  return path.join(resolveMarketplaceRoot(), '.codebuddy-connector', 'connectors.json');
}

export function connectorDir(connectorId: string): string {
  return path.join(resolveMarketplaceRoot(), 'connectors', connectorId);
}

export const SALLY_APP_DIR = path.join(os.homedir(), '.Sally');
export const ENABLED_FILE = path.join(SALLY_APP_DIR, 'mcp-connectors-enabled.json');
export const SECRETS_FILE = path.join(SALLY_APP_DIR, 'mcp-connector-secrets.json');

export function connectorServerId(connectorId: string): string {
  return `connector:${connectorId}`;
}