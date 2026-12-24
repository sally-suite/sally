import sequelize from '../models/db';
import ProjectContentSource, { ProjectContentSourceModel } from '../models/project_content_sources';
import { assertProjectAccess } from './project-access';
import { httpError } from '../utils/sandbox';

export interface EnterpriseProjectSourceInstance {
  id: string;
  typeId: string;
  title?: string;
  enabled: boolean;
  order: number;
  config: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function scopeEmailFor(projectId: number, userEmail: string): string {
  return Number(projectId) === 0 ? normalizeEmail(userEmail) : '';
}

async function assertCanReadContentSources(projectId: number, userEmail: string): Promise<void> {
  if (!Number.isFinite(projectId) || projectId < 0) {
    throw httpError(400, 'Invalid project_id');
  }
  if (Number(projectId) === 0) {
    return;
  }
  await assertProjectAccess(projectId, userEmail, 'viewer');
}

async function assertCanWriteContentSources(projectId: number, userEmail: string): Promise<void> {
  if (!Number.isFinite(projectId) || projectId < 0) {
    throw httpError(400, 'Invalid project_id');
  }
  if (Number(projectId) === 0) {
    return;
  }
  await assertProjectAccess(projectId, userEmail, 'editor');
}

function rowToInstance(row: ProjectContentSourceModel): EnterpriseProjectSourceInstance {
  const json = row.toJSON();
  return {
    id: json.id,
    typeId: json.typeId,
    title: json.title ?? undefined,
    enabled: json.enabled,
    order: json.sortOrder,
    config: (json.config as Record<string, unknown>) || {},
    createdAt: json.createdAt,
    updatedAt: json.updatedAt,
  };
}

function validatePluginPayload(plugins: unknown): EnterpriseProjectSourceInstance[] {
  if (!Array.isArray(plugins)) {
    throw httpError(400, 'plugins must be an array');
  }
  const seenTypes = new Set<string>();
  const now = new Date().toISOString();
  return plugins.map((raw, index) => {
    if (!raw || typeof raw !== 'object') {
      throw httpError(400, `Invalid plugin at index ${index}`);
    }
    const p = raw as Record<string, unknown>;
    const id = typeof p.id === 'string' ? p.id.trim() : '';
    const typeId = typeof p.typeId === 'string' ? p.typeId.trim() : '';
    if (!id || !typeId) {
      throw httpError(400, `Plugin at index ${index} missing id or typeId`);
    }
    if (seenTypes.has(typeId)) {
      throw httpError(400, `Duplicate source type: ${typeId}`);
    }
    seenTypes.add(typeId);
    const order = typeof p.order === 'number' && Number.isFinite(p.order) ? p.order : index;
    const createdAt = typeof p.createdAt === 'string' ? p.createdAt : now;
    const updatedAt = typeof p.updatedAt === 'string' ? p.updatedAt : now;
    const config =
      p.config && typeof p.config === 'object' && !Array.isArray(p.config)
        ? (p.config as Record<string, unknown>)
        : {};
    return {
      id,
      typeId,
      title: typeof p.title === 'string' ? p.title : undefined,
      enabled: typeof p.enabled === 'boolean' ? p.enabled : true,
      order,
      config,
      createdAt,
      updatedAt,
    };
  });
}

export async function listProjectContentSources(
  projectId: number,
  userEmail: string,
): Promise<EnterpriseProjectSourceInstance[]> {
  await assertCanReadContentSources(projectId, userEmail);
  const scope = scopeEmailFor(projectId, userEmail);
  const rows = await ProjectContentSource.findAll({
    where: { projectId, scopeEmail: scope },
    order: [['sortOrder', 'ASC'], ['createdAt', 'ASC']],
  });
  return rows.map(rowToInstance);
}

export async function replaceProjectContentSources(
  projectId: number,
  userEmail: string,
  pluginsRaw: unknown,
): Promise<void> {
  await assertCanWriteContentSources(projectId, userEmail);
  const plugins = validatePluginPayload(pluginsRaw);
  const scope = scopeEmailFor(projectId, userEmail);

  await sequelize.transaction(async (transaction) => {
    await ProjectContentSource.destroy({
      where: { projectId, scopeEmail: scope },
      transaction,
    });
    if (plugins.length === 0) {
      return;
    }
    await ProjectContentSource.bulkCreate(
      plugins.map((p) => ({
        id: p.id,
        projectId,
        scopeEmail: scope,
        typeId: p.typeId,
        title: p.title ?? null,
        enabled: p.enabled,
        sortOrder: p.order,
        config: p.config,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      })),
      { transaction },
    );
  });
}