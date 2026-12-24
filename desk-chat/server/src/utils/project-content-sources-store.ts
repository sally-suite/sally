import fs from 'fs/promises';
import path from 'path';
import os from 'os';

const SOURCES_DIR = path.join(os.homedir(), '.Sally', 'config', 'project-content-sources');

export interface DeskProjectSourceInstance {
  id: string;
  typeId: string;
  title?: string;
  enabled: boolean;
  order: number;
  config: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

async function ensureDir(): Promise<void> {
  await fs.mkdir(SOURCES_DIR, { recursive: true });
}

function filePath(projectId: number): string {
  return path.join(SOURCES_DIR, `${projectId}.json`);
}

export async function readProjectContentSources(projectId: number): Promise<DeskProjectSourceInstance[]> {
  await ensureDir();
  try {
    const raw = await fs.readFile(filePath(projectId), 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.plugins) ? parsed.plugins : [];
  } catch (err: any) {
    if (err?.code === 'ENOENT') return [];
    throw err;
  }
}

export async function writeProjectContentSources(
  projectId: number,
  plugins: DeskProjectSourceInstance[],
): Promise<void> {
  await ensureDir();
  const payload = { projectId, plugins, updatedAt: new Date().toISOString() };
  await fs.writeFile(filePath(projectId), JSON.stringify(payload, null, 2), 'utf-8');
}