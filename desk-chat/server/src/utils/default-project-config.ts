import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import os from 'os';

const SALLY_DIR = path.join(os.homedir(), '.Sally');
const CONFIG_DIR = path.join(SALLY_DIR, 'config');
const CONFIG_FILE = path.join(CONFIG_DIR, 'default-project.json');

const DEFAULT_CONFIG = {
  name: 'Default Project',
  path: '',
};

const DEFAULT_PROJECT_ROOT = path.join(os.homedir(), '.Sally', 'data');

export interface DefaultProjectConfig {
  name: string;
  path: string;
}

/**
 * Ensure the config directory exists.
 */
async function ensureConfigDir(): Promise<void> {
  await fs.mkdir(CONFIG_DIR, { recursive: true });
}

/**
 * Read the default project config from ~/.Sally/config/default-project.json.
 * If the file doesn't exist, create it with default values (backward compatibility).
 */
export async function getDefaultProjectConfig(): Promise<DefaultProjectConfig> {
  try {
    const content = await fs.readFile(CONFIG_FILE, 'utf-8');
    const config = JSON.parse(content);
    return {
      name: config.name || DEFAULT_CONFIG.name,
      path: config.path || DEFAULT_CONFIG.path,
    };
  } catch {
    // File doesn't exist or is invalid — create it with defaults
    await ensureConfigDir();
    await fs.writeFile(CONFIG_FILE, JSON.stringify(DEFAULT_CONFIG, null, 2), 'utf-8');
    return { ...DEFAULT_CONFIG };
  }
}

/**
 * Update the default project config in ~/.Sally/config/default-project.json.
 */
export async function updateDefaultProjectConfig(name: string, projectPath: string): Promise<DefaultProjectConfig> {
  const config: DefaultProjectConfig = {
    name: name || DEFAULT_CONFIG.name,
    path: projectPath || '',
  };
  await ensureConfigDir();
  await fs.writeFile(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf-8');
  return config;
}

/**
 * Resolve the default project root directory.
 * - If a custom path is configured, use it.
 * - Otherwise, fall back to ~/.Sally/data.
 */
export async function resolveDefaultProjectRoot(): Promise<string> {
  const config = await getDefaultProjectConfig();
  const root = config.path && config.path.trim() ? config.path : DEFAULT_PROJECT_ROOT;
  await fs.mkdir(root, { recursive: true });
  return root;
}