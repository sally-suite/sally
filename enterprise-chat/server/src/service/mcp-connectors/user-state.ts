import fs from 'fs/promises';
import path from 'path';
import type { ConnectorAuthStatus } from './types';
import { MARKETPLACE_STATE_DIR } from '../../constants/paths';

interface EnabledStore {
  enabled: string[];
  authStatus: Record<string, ConnectorAuthStatus>;
}

interface SecretsStore {
  [connectorId: string]: Record<string, string>;
}

function requireEmail(userEmail: string | undefined): string {
  const email = (userEmail || '').trim().toLowerCase();
  if (!email) throw new Error('User email required for marketplace state');
  return email;
}

function userStateDir(userEmail: string): string {
  const key = Buffer.from(requireEmail(userEmail)).toString('base64url');
  return path.join(MARKETPLACE_STATE_DIR, 'users', key);
}

function enabledPath(userEmail: string): string {
  return path.join(userStateDir(userEmail), 'enabled.json');
}

function secretsPath(userEmail: string): string {
  return path.join(userStateDir(userEmail), 'secrets.json');
}

async function ensureUserDir(userEmail: string): Promise<void> {
  await fs.mkdir(userStateDir(userEmail), { recursive: true });
}

async function readEnabled(userEmail: string): Promise<EnabledStore> {
  try {
    const raw = await fs.readFile(enabledPath(userEmail), 'utf-8');
    const parsed = JSON.parse(raw) as EnabledStore;
    return {
      enabled: Array.isArray(parsed.enabled) ? parsed.enabled : [],
      authStatus: parsed.authStatus && typeof parsed.authStatus === 'object' ? parsed.authStatus : {},
    };
  } catch {
    return { enabled: [], authStatus: {} };
  }
}

async function writeEnabled(userEmail: string, store: EnabledStore): Promise<void> {
  await ensureUserDir(userEmail);
  const file = enabledPath(userEmail);
  const tmp = file + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(store, null, 2), 'utf-8');
  await fs.rename(tmp, file);
}

async function readSecrets(userEmail: string): Promise<SecretsStore> {
  try {
    const raw = await fs.readFile(secretsPath(userEmail), 'utf-8');
    return JSON.parse(raw) as SecretsStore;
  } catch {
    return {};
  }
}

async function writeSecrets(userEmail: string, store: SecretsStore): Promise<void> {
  await ensureUserDir(userEmail);
  const file = secretsPath(userEmail);
  const tmp = file + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(store, null, 2), 'utf-8');
  await fs.rename(tmp, file);
}

export async function listEnabledConnectorIds(userEmail: string): Promise<string[]> {
  const store = await readEnabled(userEmail);
  return [...store.enabled];
}

export async function isConnectorEnabled(connectorId: string, userEmail?: string): Promise<boolean> {
  if (!userEmail) return false;
  const store = await readEnabled(userEmail);
  return store.enabled.includes(connectorId);
}

export async function getConnectorAuthStatus(
  connectorId: string,
  userEmail?: string
): Promise<ConnectorAuthStatus> {
  if (!userEmail) return 'disconnected';
  const store = await readEnabled(userEmail);
  return store.authStatus[connectorId] || 'disconnected';
}

export async function setConnectorEnabled(
  connectorId: string,
  enabled: boolean,
  userEmail: string
): Promise<void> {
  const email = requireEmail(userEmail);
  const store = await readEnabled(email);
  const set = new Set(store.enabled);
  if (enabled) set.add(connectorId);
  else {
    set.delete(connectorId);
    delete store.authStatus[connectorId];
  }
  store.enabled = Array.from(set);
  if (enabled && !store.authStatus[connectorId]) {
    store.authStatus[connectorId] = 'disconnected';
  }
  await writeEnabled(email, store);
}

export async function setConnectorAuthStatus(
  connectorId: string,
  status: ConnectorAuthStatus,
  userEmail: string
): Promise<void> {
  const email = requireEmail(userEmail);
  const store = await readEnabled(email);
  store.authStatus[connectorId] = status;
  await writeEnabled(email, store);
}

export async function getConnectorSecrets(
  connectorId: string,
  userEmail: string
): Promise<Record<string, string>> {
  const store = await readSecrets(requireEmail(userEmail));
  return { ...(store[connectorId] || {}) };
}

export async function setConnectorSecrets(
  connectorId: string,
  secrets: Record<string, string>,
  userEmail: string
): Promise<void> {
  const email = requireEmail(userEmail);
  const enabledStore = await readEnabled(email);
  const secretsStore = await readSecrets(email);
  if (!secrets || Object.keys(secrets).length === 0) {
    delete secretsStore[connectorId];
  } else {
    secretsStore[connectorId] = { ...secrets };
  }
  await writeSecrets(email, secretsStore);
  const hasValues = Object.values(secrets || {}).some((v) => String(v || '').trim());
  if (hasValues) {
    enabledStore.authStatus[connectorId] = 'connected';
    await writeEnabled(email, enabledStore);
  }
}

export async function initConnectorUserState(_userEmail?: string): Promise<void> {
  /* per-request file IO */
}