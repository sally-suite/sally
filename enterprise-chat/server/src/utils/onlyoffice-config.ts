import Config from '../models/config';

/**
 * Central runtime config for OnlyOffice Document Server integration.
 *
 * Values are admin-managed (web-admin "OnlyOffice 集成" page) and stored in the
 * `config` KV table; each falls back to the deployment env var and finally to
 * the same defaults the env-only implementation used. A short TTL cache keeps
 * the hot path (every /api/onlyoffice/session) cheap while making admin edits
 * effective without a server restart.
 */

export type OnlyOfficeEdition = 'developer' | 'enterprise';

export interface OnlyOfficeRuntimeConfig {
  edition: OnlyOfficeEdition;
  /** Browser-facing Document Server base URL (api.js, iframe). */
  publicUrl: string;
  /** Document Server → app base (document.url / callbackUrl as seen from DS). */
  internalUrl: string;
  /** app → Document Server base (callback save download). */
  dsInternalUrl: string;
  jwtEnabled: boolean;
  jwtSecret: string;
  /** Whether the multi-user document collaboration (room chat) mode is offered. */
  collaboration: boolean;
}

export interface OnlyOfficeStoredConfig {
  edition: string;
  publicUrl: string;
  internalUrl: string;
  dsInternalUrl: string;
  jwtEnabled: string;
  jwtSecret: string;
  collaboration: string;
}

const CONFIG_KEYS = {
  edition: 'onlyoffice_edition',
  publicUrl: 'onlyoffice_url',
  internalUrl: 'onlyoffice_internal_url',
  dsInternalUrl: 'onlyoffice_ds_internal_url',
  jwtEnabled: 'onlyoffice_jwt_enabled',
  jwtSecret: 'onlyoffice_jwt_secret',
  collaboration: 'onlyoffice_collaboration',
} as const;

const CACHE_TTL_MS = 10_000;

let cache: { value: OnlyOfficeRuntimeConfig; at: number } | null = null;

export function invalidateOnlyOfficeConfigCache(): void {
  cache = null;
}

function envEdition(): OnlyOfficeEdition {
  const raw = (process.env.ONLYOFFICE_EDITION || 'community').toLowerCase();
  return raw === 'community' || raw === 'enterprise' ? 'enterprise' : 'developer';
}

function envJwtEnabled(): boolean {
  const raw = (process.env.ONLYOFFICE_JWT_ENABLED || '').trim().toLowerCase();
  if (raw === 'true' || raw === '1') return true;
  // Default off — matches compose / release .env; avoids DS refusing document.url.
  return false;
}

function envJwtSecret(): string {
  const explicit = (process.env.ONLYOFFICE_JWT_SECRET || '').trim();
  if (explicit) return explicit;
  if (!envJwtEnabled()) return '';
  // Stock only-chat/onlyoffice/docker-compose.yml default when JWT_SECRET is unset.
  return 'my-super-secret-jwt-key-change-me';
}

function envCollaboration(): boolean {
  return process.env.ONLYOFFICE_COLLABORATION !== 'false';
}

function normalizeUrl(value: string): string {
  return value.trim().replace(/\/+$/, '');
}

function normalizeEdition(value: string): OnlyOfficeEdition {
  const v = (value || '').trim().toLowerCase();
  return v === 'enterprise' || v === 'community' ? 'enterprise' : 'developer';
}

/** app → DS fallback: derive from the compose topology when not explicit. */
function envDsInternalUrl(): string {
  const explicit = (process.env.ONLYOFFICE_DS_INTERNAL_URL || '').trim();
  if (explicit) return normalizeUrl(explicit);
  const internalApi = (process.env.ONLYOFFICE_INTERNAL_URL || '').trim();
  if (/^https?:\/\/app(?::|\/|$)/i.test(internalApi)) {
    return 'http://onlyoffice';
  }
  return envOnlyOfficeUrl();
}

/** DS → app fallback: DOMAIN_NAME or host.docker.internal for local dev. */

async function readConfigRow(name: string): Promise<string | null> {
  const row = await Config.findOne({ where: { name } });
  return row ? (row.get('value') as string) : null;
}

async function readStoredConfig(): Promise<OnlyOfficeStoredConfig> {
  const [edition, publicUrl, internalUrl, dsInternalUrl, jwtEnabled, jwtSecret, collaboration] =
    await Promise.all([
      readConfigRow(CONFIG_KEYS.edition),
      readConfigRow(CONFIG_KEYS.publicUrl),
      readConfigRow(CONFIG_KEYS.internalUrl),
      readConfigRow(CONFIG_KEYS.dsInternalUrl),
      readConfigRow(CONFIG_KEYS.jwtEnabled),
      readConfigRow(CONFIG_KEYS.jwtSecret),
      readConfigRow(CONFIG_KEYS.collaboration),
    ]);
  return {
    edition: edition ?? '',
    publicUrl: publicUrl ?? '',
    internalUrl: internalUrl ?? '',
    dsInternalUrl: dsInternalUrl ?? '',
    jwtEnabled: jwtEnabled ?? '',
    jwtSecret: jwtSecret ?? '',
    collaboration: collaboration ?? '',
  };
}

/** Admin-facing raw view: DB value with empty string meaning "not set" (env in effect). */
export async function getOnlyOfficeStoredConfig(): Promise<OnlyOfficeStoredConfig> {
  return readStoredConfig();
}

/**
 * Resolve the effective runtime config. Never throws: on any DB failure we
 * fall back to env so the editor keeps working.
 */
export async function getOnlyOfficeConfig(): Promise<OnlyOfficeRuntimeConfig> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.value;
  let stored: OnlyOfficeStoredConfig;
  try {
    stored = await readStoredConfig();
  } catch (e) {
    console.warn('[onlyoffice-config] DB read failed, using env defaults:', e);
    stored = {
      edition: '',
      publicUrl: '',
      internalUrl: '',
      dsInternalUrl: '',
      jwtEnabled: '',
      jwtSecret: '',
      collaboration: '',
    };
  }
  const jwtEnabled = stored.jwtEnabled.trim()
    ? stored.jwtEnabled.trim() !== 'false'
    : envJwtEnabled();
  const jwtSecret = stored.jwtSecret.trim() || envJwtSecret();
  const value: OnlyOfficeRuntimeConfig = {
    edition: stored.edition.trim() ? normalizeEdition(stored.edition) : envEdition(),
    publicUrl: normalizeUrl(stored.publicUrl) || envOnlyOfficeUrl(),
    internalUrl: normalizeUrl(stored.internalUrl) || envInternalUrl(),
    dsInternalUrl: normalizeUrl(stored.dsInternalUrl) || envDsInternalUrl(),
    jwtEnabled,
    jwtSecret,
    collaboration: stored.collaboration.trim()
      ? stored.collaboration.trim() !== 'false'
      : envCollaboration(),
  };
  cache = { value, at: Date.now() };
  return value;
}

export async function saveOnlyOfficeStoredConfig(
  patch: Partial<OnlyOfficeStoredConfig>
): Promise<void> {
  const entries: [string, string][] = [];
  if (patch.edition !== undefined) entries.push([CONFIG_KEYS.edition, normalizeEdition(patch.edition)]);
  if (patch.publicUrl !== undefined) entries.push([CONFIG_KEYS.publicUrl, patch.publicUrl.trim()]);
  if (patch.internalUrl !== undefined) entries.push([CONFIG_KEYS.internalUrl, patch.internalUrl.trim()]);
  if (patch.dsInternalUrl !== undefined) entries.push([CONFIG_KEYS.dsInternalUrl, patch.dsInternalUrl.trim()]);
  if (patch.jwtEnabled !== undefined) entries.push([CONFIG_KEYS.jwtEnabled, patch.jwtEnabled.trim()]);
  if (patch.jwtSecret !== undefined) entries.push([CONFIG_KEYS.jwtSecret, patch.jwtSecret.trim()]);
  if (patch.collaboration !== undefined) entries.push([CONFIG_KEYS.collaboration, patch.collaboration.trim()]);
  for (const [name, value] of entries) {
    await Config.upsert({ name, value });
  }
  invalidateOnlyOfficeConfigCache();
}

/** Same semantics as the previous route-local helpers. */
export function shouldSignOnlyOfficeConfig(cfg: OnlyOfficeRuntimeConfig): boolean {
  return cfg.jwtEnabled && Boolean(cfg.jwtSecret);
}

function envInternalUrl(): string {
  const explicit = (process.env.ONLYOFFICE_INTERNAL_URL || '').trim();
  if (explicit) return normalizeUrl(explicit);
  const port = process.env.PORT || '3000';
  // Builtin Document Server in the same compose network (see release/docker-compose.yml).
  if (process.env.ONLYOFFICE_DS_INTERNAL_URL?.trim()) {
    return `http://app:${port}`;
  }
  const domain = (process.env.DOMAIN_NAME || '').replace(/\/+$/, '');
  if (domain && !/localhost|127\.0\.0\.1/i.test(domain)) {
    return domain;
  }
  return `http://host.docker.internal:${port}`;
}

function envOnlyOfficeUrl(): string {
  return (process.env.ONLYOFFICE_URL || 'http://localhost:8000').replace(/\/+$/, '');
}
