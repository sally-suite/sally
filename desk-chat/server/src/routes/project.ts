import { FastifyInstance } from 'fastify';
import Project from '../models/projects';
import { getDefaultProjectConfig, updateDefaultProjectConfig } from '../utils/default-project-config';

export async function projectRoutes(fastify: FastifyInstance) {
  // POST /api/project/add_project
  fastify.post('/add_project', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized: Missing email' });
    }
    const { name, description, storage = 'local', path } = request.body as any;
    if (!name) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing project name' });
    }
    const project = await Project.create({ name, description, email, storage, path });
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
          email,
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
    const config = await getDefaultProjectConfig();
    return {
      code: 0,
      data: {
        id: 0,
        name: config.name,
        email,
        storage: 'local',
        path: config.path,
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