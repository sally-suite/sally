import fs from 'fs/promises';
import path from 'path';
import type { ConnectorAuthStatus } from './types';
import { ENABLED_FILE, SECRETS_FILE, SALLY_APP_DIR } from './paths';

interface EnabledStore {
  enabled: string[];
  authStatus: Record<string, ConnectorAuthStatus>;
}

interface SecretsStore {
  [connectorId: string]: Record<string, string>;
}

let enabledStore: EnabledStore = { enabled: [], authStatus: {} };
let secretsStore: SecretsStore = {};
let loaded = false;

async function ensureDir(): Promise<void> {
  await fs.mkdir(SALLY_APP_DIR, { recursive: true });
}

async function loadStores(): Promise<void> {
  if (loaded) return;
  await ensureDir();
  try {
    const raw = await fs.readFile(ENABLED_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as EnabledStore;
    enabledStore = {
      enabled: Array.isArray(parsed.enabled) ? parsed.enabled : [],
      authStatus: parsed.authStatus && typeof parsed.authStatus === 'object' ? parsed.authStatus : {},
    };
  } catch {
    enabledStore = { enabled: [], authStatus: {} };
  }
  try {
    const raw = await fs.readFile(SECRETS_FILE, 'utf-8');
    secretsStore = JSON.parse(raw) as SecretsStore;
  } catch {
    secretsStore = {};
  }
  loaded = true;
}

async function saveEnabled(): Promise<void> {
  await ensureDir();
  const tmp = ENABLED_FILE + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(enabledStore, null, 2), 'utf-8');
  await fs.rename(tmp, ENABLED_FILE);
}

async function saveSecrets(): Promise<void> {
  await ensureDir();
  const tmp = SECRETS_FILE + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(secretsStore, null, 2), 'utf-8');
  await fs.rename(tmp, SECRETS_FILE);
}

export async function listEnabledConnectorIds(): Promise<string[]> {
  await loadStores();
  return [...enabledStore.enabled];
}

export function isConnectorEnabled(connectorId: string): boolean {
  return enabledStore.enabled.includes(connectorId);
}

export function getConnectorAuthStatus(connectorId: string): ConnectorAuthStatus {
  return enabledStore.authStatus[connectorId] || 'disconnected';
}

export async function setConnectorEnabled(connectorId: string, enabled: boolean): Promise<void> {
  await loadStores();
  const set = new Set(enabledStore.enabled);
  if (enabled) set.add(connectorId);
  else {
    set.delete(connectorId);
    delete enabledStore.authStatus[connectorId];
  }
  enabledStore.enabled = Array.from(set);
  if (enabled && !enabledStore.authStatus[connectorId]) {
    enabledStore.authStatus[connectorId] = 'disconnected';
  }
  await saveEnabled();
}

export async function setConnectorAuthStatus(connectorId: string, status: ConnectorAuthStatus): Promise<void> {
  await loadStores();
  enabledStore.authStatus[connectorId] = status;
  await saveEnabled();
}

export async function getConnectorSecrets(connectorId: string): Promise<Record<string, string>> {
  await loadStores();
  return { ...(secretsStore[connectorId] || {}) };
}

export async function setConnectorSecrets(
  connectorId: string,
  secrets: Record<string, string>
): Promise<void> {
  await loadStores();
  if (!secrets || Object.keys(secrets).length === 0) {
    delete secretsStore[connectorId];
  } else {
    secretsStore[connectorId] = { ...secrets };
  }
  await saveSecrets();
  const hasValues = Object.values(secrets || {}).some((v) => String(v || '').trim());
  if (hasValues) {
    enabledStore.authStatus[connectorId] = 'connected';
    await saveEnabled();
  }
}

/** Warm load on server boot (optional). */
export async function initConnectorUserState(): Promise<void> {
  await loadStores();
}