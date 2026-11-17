import type { ServerConfig } from './manager';

export type McpAuthMode = 'none' | 'org' | 'user';

export function resolveAuthMode(config: ServerConfig): McpAuthMode {
  if (config.authMode === 'none' || config.authMode === 'org' || config.authMode === 'user') {
    return config.authMode;
  }
  const headers = config.auth?.headers;
  if (headers && Object.keys(headers).length > 0) return 'org';
  if (config.authRequired) return 'user';
  return 'none';
}

/** Remove per-user secrets from catalog config before persisting or returning to clients. */
export function sanitizeCatalogConfig(config: ServerConfig): ServerConfig {
  const mode = resolveAuthMode(config);
  if (mode !== 'org' && config.auth?.headers) {
    const { headers: _h, ...authRest } = config.auth;
    const nextAuth = Object.keys(authRest).length > 0 ? authRest : undefined;
    return { ...config, auth: nextAuth, authMode: mode === 'user' ? 'user' : config.authMode ?? 'user' };
  }
  return { ...config, authMode: mode };
}

export function defaultAuthModeForNewServer(authRequired?: boolean, orgHeaders?: Record<string, string>): McpAuthMode {
  if (orgHeaders && Object.keys(orgHeaders).length > 0) return 'org';
  if (authRequired) return 'user';
  return 'none';
}