import { FastifyInstance } from 'fastify';
import Project from '../models/projects';
import { getDefaultProjectConfig, updateDefaultProjectConfig, resolveDefaultProjectRoot } from '../utils/default-project-config';
import { localDeskRecordEmail } from '../utils/local-data-scope';
import {
  readProjectContentSources,
  writeProjectContentSources,
} from '../utils/project-content-sources-store';

/**
 * 默认项目「读时合成」出的列表首行（不落库）。
 *
 * 默认项目没有对应的 DB 行：名字与路径的事实源是
 * ~/.Sally/config/default-project.json；id 固定为 0（前端
 * DEFAULT_CHAT_PROJECT_ID 哨兵），不占用自增主键。
 * 在 handler 里合成而不是让每个消费端各自造一行，是为了让本机 UI、relay 中继
 * （企业端「我的电脑」/ 未来的手机端）看到的是同一份列表。
 */
async function buildDefaultProjectRow() {
  const [config, root] = await Promise.all([
    getDefaultProjectConfig(),
    resolveDefaultProjectRoot(),
  ]);
  return {
    id: 0,
    name: config.name,
    description: '',
    email: localDeskRecordEmail(),
    storage: 'local',
    // 输出「已解析」的沙箱根路径（与 utils/project-root.ts 同一口径），
    // 消费端（本机 UI / 中继到企业端·手机端）不必再二次请求 file_project_path
    path: root,
    isDefault: true,
  };
}

export async function projectRoutes(fastify: FastifyInstance) {
  // POST /api/project/add_project
  fastify.post('/add_project', async (request, reply) => {
    const recordEmail = localDeskRecordEmail();
    const { name, description, storage = 'local', path } = request.body as any;
    if (!name) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing project name' });
    }
    const project = await Project.create({ name, description, email: recordEmail, storage, path });
    return { code: 0, data: project, message: 'Project created successfully' };
  });

  // POST /api/project/get_projects
  fastify.post('/get_projects', async (request, reply) => {
    let body: any = {};
    try { body = request.body as any; } catch { /* empty */ }
    const { limit = 9999, offset = 0 } = body;
    const [defaultRow, list] = await Promise.all([
      buildDefaultProjectRow(),
      Project.findAll({
        order: [['createdAt', 'DESC']],
        limit: Number(limit),
        offset: Number(offset),
      }),
    ]);
    return { code: 0, data: [defaultRow, ...list], message: '' };
  });

  // GET /api/project/get_projects
  fastify.get('/get_projects', async () => {
    const [defaultRow, list] = await Promise.all([
      buildDefaultProjectRow(),
      Project.findAll({
        order: [['createdAt', 'DESC']],
      }),
    ]);
    return { code: 0, data: [defaultRow, ...list], message: '' };
  });

  // POST /api/project/remove_project
  fastify.post('/remove_project', async (request, reply) => {
    const { id } = request.body as any;
    if (!id) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing project ID' });
    }
    const deletedRows = await Project.destroy({ where: { id } });
    if (deletedRows === 0) {
      return { code: 404, data: 0, message: 'Project not found or not owned by user' };
    }
    return { code: 0, data: deletedRows, message: 'delete success' };
  });

  // POST /api/project/update_project
  fastify.post('/update_project', async (request, reply) => {
    const recordEmail = localDeskRecordEmail();
    const body = request.body as any;
    const { id, ...updateFields } = body;
    if (id === undefined || id === null) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing project ID' });
    }

    // Default project (id === 0) is stored in ~/.Sally/config/default-project.json, not in the DB
    if (Number(id) === 0) {
      const config = await updateDefaultProjectConfig(
        updateFields.name || '',
        updateFields.path || ''
      );
      return {
        code: 0,
        data: {
          id: 0,
          name: config.name,
          email: recordEmail,
          storage: 'local',
          path: config.path,
        },
        message: 'Project updated successfully',
      };
    }

    const allowedFields = ['name', 'description', 'storage', 'path'];
    const sanitizedUpdates: any = {};
    for (const field of allowedFields) {
      if (field in updateFields) {
        sanitizedUpdates[field] = updateFields[field];
      }
    }
    if (Object.keys(sanitizedUpdates).length === 0) {
      return reply.code(400).send({ code: 400, data: null, message: 'No valid fields to update' });
    }
    const [updatedRows] = await Project.update(sanitizedUpdates, { where: { id } });
    if (updatedRows === 0) {
      return reply.code(404).send({ code: 404, data: null, message: 'Project not found or not owned by user' });
    }
    const updatedProject = await Project.findOne({ where: { id } });
    return { code: 0, data: updatedProject, message: 'Project updated successfully' };
  });

  // GET /api/project/default_project
  fastify.get('/default_project', async () => {
    const recordEmail = localDeskRecordEmail();
    const config = await getDefaultProjectConfig();
    return {
      code: 0,
      data: {
        id: 0,
        name: config.name,
        email: recordEmail,
        storage: 'local',
        path: config.path,
      },
      message: '',
    };
  });

  // POST /api/project/select_folder
  fastify.post('/select_folder', async () => {
    return { code: 0, data: { available: false, method: 'webkitdirectory' }, message: '' };
  });

  fastify.get('/select_folder', async () => ({
    code: 0,
    data: { available: false, message: 'Use frontend folder picker (input[webkitdirectory] or manual path input)' },
    message: '',
  }));

  // POST /api/project/get_content_sources — optional per-project integrations (wiki, zotero, …)
  fastify.post('/get_content_sources', async (request, reply) => {
    const { project_id: projectIdRaw } = request.body as { project_id?: number };
    const projectId = Number(projectIdRaw);
    if (!Number.isFinite(projectId) || projectId < 0) {
      return reply.code(400).send({ code: 400, data: null, message: 'Invalid project_id' });
    }
    const plugins = await readProjectContentSources(projectId);
    return { code: 0, data: { plugins }, message: '' };
  });

  // POST /api/project/set_content_sources
  fastify.post('/set_content_sources', async (request, reply) => {
    const body = request.body as { project_id?: number; plugins?: unknown };
    const projectId = Number(body.project_id);
    if (!Number.isFinite(projectId) || projectId < 0) {
      return reply.code(400).send({ code: 400, data: null, message: 'Invalid project_id' });
    }
    if (!Array.isArray(body.plugins)) {
      return reply.code(400).send({ code: 400, data: null, message: 'plugins must be an array' });
    }
    await writeProjectContentSources(projectId, body.plugins as any);
    return { code: 0, data: { ok: true }, message: '' };
  });
}