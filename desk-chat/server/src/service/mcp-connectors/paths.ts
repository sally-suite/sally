import fs from 'fs';
import os from 'os';
import path from 'path';

/** Relative to desk-chat/server (or enterprise `data/`): see data/connectors-marketplace/README.md */
export const BUNDLED_MARKETPLACE_SEGMENTS = ['data', 'connectors-marketplace'] as const;

const WORKBUDDY_MARKETPLACE = path.join(os.homedir(), '.workbuddy', 'connectors-marketplace');

function existsDir(dir: string): boolean {
  try {
    return fs.statSync(dir).isDirectory();
  } catch {
    return false;
  }
}

/** Candidate bundled paths (Desk cwd = server dir; dev may run from repo root). */
export function bundledMarketplaceCandidates(): string[] {
  const tail = path.join(...BUNDLED_MARKETPLACE_SEGMENTS);
  const serverDir = (process.env.SALLY_SERVER_DIR || '').trim();
  const out: string[] = [];
  if (serverDir) out.push(path.join(serverDir, tail));
  out.push(path.join(process.cwd(), tail));
  out.push(path.join(process.cwd(), 'server', tail));
  // Compiled output: dist/service/mcp-connectors → server/data/...
  out.push(path.join(__dirname, '..', '..', '..', 'data', 'connectors-marketplace'));
  out.push(path.join(__dirname, '..', '..', 'data', 'connectors-marketplace'));
  return [...new Set(out.map((p) => path.resolve(p)))];
}

export function resolveMarketplaceRoot(): string {
  const fromEnv = (process.env.CONNECTORS_MARKETPLACE_PATH || '').trim();
  if (fromEnv) {
    const resolved = path.resolve(fromEnv);
    if (existsDir(resolved)) return resolved;
  }
  for (const candidate of bundledMarketplaceCandidates()) {
    if (existsDir(candidate) && fs.existsSync(path.join(candidate, '.codebuddy-connector', 'connectors.json'))) {
      return candidate;
    }
  }
  if (existsDir(WORKBUDDY_MARKETPLACE)) return WORKBUDDY_MARKETPLACE;
  return fromEnv ? path.resolve(fromEnv) : WORKBUDDY_MARKETPLACE;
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