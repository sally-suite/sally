import { FastifyInstance } from 'fastify';
import path from 'path';
import fsp from 'fs/promises';
import Project from '../models/projects';
import {
  getUserSandboxRoot,
  createProjectDirectory
} from '../utils/sandbox';

export async function projectRoutes(fastify: FastifyInstance) {
  // POST /api/project/add_project
  fastify.post('/add_project', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized: Missing email' });
    }
    // Enterprise: the storage path is decided by the server (per-user sandbox),
    // any client-provided `path` is ignored for security reasons.
    const { name, description } = request.body as any;
    if (!name) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing project name' });
    }
    let projectPath: string;
    try {
      projectPath = await createProjectDirectory(email, name);
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }
    const project = await Project.create({
      name,
      description,
      email,
      storage: 'local',
      path: projectPath
    });
    return { code: 0, data: project, message: 'Project created successfully' };
  });

  // POST /api/project/get_projects
  fastify.post('/get_projects', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    let body: any = {};
    try { body = request.body as any; } catch { /* empty */ }
    const { limit = 9999, offset = 0 } = body;
    const list = await Project.findAll({
      where: { email },
      order: [['createdAt', 'DESC']],
      limit: Number(limit),
      offset: Number(offset),
    });
    return { code: 0, data: list, message: '' };
  });

  // GET /api/project/get_projects
  fastify.get('/get_projects', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const list = await Project.findAll({
      where: { email },
      order: [['createdAt', 'DESC']],
    });
    return { code: 0, data: list, message: '' };
  });

  // POST /api/project/remove_project
  fastify.post('/remove_project', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { id } = request.body as any;
    if (!id) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing project ID' });
    }
    const deletedRows = await Project.destroy({ where: { id, email } });
    if (deletedRows === 0) {
      return { code: 404, data: 0, message: 'Project not found or not owned by user' };
    }
    return { code: 0, data: deletedRows, message: 'delete success' };
  });

  // POST /api/project/update_project
  fastify.post('/update_project', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const body = request.body as any;
    const { id, ...updateFields } = body;
    if (id === undefined || id === null) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing project ID' });
    }

    // Default project (id === 0) in the enterprise server maps to the
    // user's per-user sandbox directory ({sandbox}/default). It is NOT
    // configurable to an arbitrary path.
    if (Number(id) === 0) {
      const sandboxRoot = await getUserSandboxRoot(email);
      const defaultRoot = path.join(sandboxRoot, 'default');
      await fsp.mkdir(defaultRoot, { recursive: true });
      return {
        code: 0,
        data: {
          id: 0,
          name: updateFields.name || 'Default Project',
          email,
          storage: 'local',
          path: defaultRoot,
        },
        message: 'Project updated successfully',
      };
    }

    // Enterprise: `storage` and `path` are server-managed and can never be
    // changed by clients (would break sandbox isolation).
    const allowedFields = ['name', 'description'];
    const sanitizedUpdates: any = {};
    for (const field of allowedFields) {
      if (field in updateFields) {
        sanitizedUpdates[field] = updateFields[field];
      }
    }
    if (Object.keys(sanitizedUpdates).length === 0) {
      return reply.code(400).send({ code: 400, data: null, message: 'No valid fields to update' });
    }
    const [updatedRows] = await Project.update(sanitizedUpdates, { where: { id, email } });
    if (updatedRows === 0) {
      return reply.code(404).send({ code: 404, data: null, message: 'Project not found or not owned by user' });
    }
    const updatedProject = await Project.findOne({ where: { id, email } });
    return { code: 0, data: updatedProject, message: 'Project updated successfully' };
  });

  // GET /api/project/default_project
  fastify.get('/default_project', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const sandboxRoot = await getUserSandboxRoot(email);
    const defaultRoot = path.join(sandboxRoot, 'default');
    await fsp.mkdir(defaultRoot, { recursive: true });
    return {
      code: 0,
      data: {
        id: 0,
        name: 'Default Project',
        email,
        storage: 'local',
        path: defaultRoot,
      },
      message: '',
    };
  });

  // POST /api/project/select_folder
  fastify.post('/select_folder', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { action } = request.body as any;
    if (action === 'check_available') {
      return { code: 0, data: { available: false, method: 'webkitdirectory' }, message: '' };
    }
    return reply.code(400).send({ code: 400, data: null, message: 'Unknown action' });
  });

  fastify.get('/select_folder', async () => ({
    code: 0,
    data: { available: false, message: 'Use frontend folder picker (input[webkitdirectory] or manual path input)' },
    message: '',
  }));
}