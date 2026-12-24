import { FastifyInstance } from 'fastify';
import path from 'path';
import fsp from 'fs/promises';
import Project from '../models/projects';
import {
  getUserSandboxRoot,
  createProjectDirectory
} from '../utils/sandbox';
import {
  addProjectMember,
  approveProjectAccessRequest,
  getProjectSharePreview,
  listPendingAccessRequests,
  listProjectMembers,
  listProjectsForUser,
  rejectProjectAccessRequest,
  removeProjectMember,
  requestProjectAccess,
} from '../service/project-access';
import {
  listProjectContentSources,
  replaceProjectContentSources,
} from '../service/project-content-sources';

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
    const list = await listProjectsForUser(email);
    const sliced = list.slice(Number(offset), Number(offset) + Number(limit));
    return { code: 0, data: sliced, message: '' };
  });

  // GET /api/project/get_projects
  fastify.get('/get_projects', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const list = await listProjectsForUser(email);
    return { code: 0, data: list, message: '' };
  });

  // POST /api/project/members/add — owner invites another registered user
  fastify.post('/members/add', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { projectId, memberEmail, role } = request.body as {
      projectId?: number;
      memberEmail?: string;
      role?: 'editor' | 'viewer';
    };
    if (Number(projectId) === 0) {
      // Default project is a per-user private workspace — no membership sharing.
      return reply.code(400).send({ code: 400, data: null, message: 'Default project cannot be shared' });
    }

    if (!projectId || !memberEmail) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or memberEmail' });
    }
    try {
      const row = await addProjectMember(email, Number(projectId), memberEmail, role || 'editor');
      return { code: 0, data: row, message: 'ok' };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });

  // POST /api/project/members/remove
  fastify.post('/members/remove', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { projectId, memberEmail } = request.body as { projectId?: number; memberEmail?: string };
    if (!projectId || !memberEmail) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or memberEmail' });
    }
    try {
      const ok = await removeProjectMember(email, Number(projectId), memberEmail);
      if (!ok) {
        return reply.code(404).send({ code: 404, data: null, message: 'Member not found' });
      }
      return { code: 0, data: { ok: true }, message: 'ok' };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });

  // GET /api/project/share/preview?projectId= — share link landing (logged-in)
  fastify.get('/share/preview', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { projectId: raw } = request.query as { projectId?: string };
    const projectId = raw ? Number(raw) : NaN;
    if (!Number.isFinite(projectId) || projectId <= 0) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });
    }
    try {
      const preview = await getProjectSharePreview(projectId, email);
      return { code: 0, data: preview, message: 'ok' };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });

  // POST /api/project/access/request
  fastify.post('/access/request', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { projectId, role, message } = request.body as {
      projectId?: number;
      role?: 'editor' | 'viewer';
      message?: string;
    };
    if (!projectId) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });
    }
    try {
      const row = await requestProjectAccess(email, Number(projectId), role || 'editor', message);
      return { code: 0, data: row, message: 'ok' };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });

  // GET /api/project/access/requests?projectId= — owner: pending applications
  fastify.get('/access/requests', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { projectId: raw } = request.query as { projectId?: string };
    const projectId = raw ? Number(raw) : NaN;
    if (!Number.isFinite(projectId)) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });
    }
    try {
      const list = await listPendingAccessRequests(email, projectId);
      return { code: 0, data: list, message: 'ok' };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });

  // POST /api/project/access/approve
  fastify.post('/access/approve', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { projectId, requesterEmail, role } = request.body as {
      projectId?: number;
      requesterEmail?: string;
      role?: 'editor' | 'viewer';
    };
    if (!projectId || !requesterEmail) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or requesterEmail' });
    }
    try {
      await approveProjectAccessRequest(email, Number(projectId), requesterEmail, role);
      return { code: 0, data: { ok: true }, message: 'ok' };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });

  // POST /api/project/access/reject
  fastify.post('/access/reject', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { projectId, requesterEmail } = request.body as {
      projectId?: number;
      requesterEmail?: string;
    };
    if (!projectId || !requesterEmail) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or requesterEmail' });
    }
    try {
      await rejectProjectAccessRequest(email, Number(projectId), requesterEmail);
      return { code: 0, data: { ok: true }, message: 'ok' };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });

  // GET /api/project/members?projectId=
  fastify.get('/members', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { projectId: raw } = request.query as { projectId?: string };
    const projectId = raw ? Number(raw) : NaN;
    if (!Number.isFinite(projectId)) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });
    }
    try {
      const members = await listProjectMembers(email, projectId);
      return { code: 0, data: members, message: 'ok' };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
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

  // POST /api/project/get_content_sources — optional per-project integrations (wiki, zotero, …)
  fastify.post('/get_content_sources', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { project_id: projectIdRaw } = request.body as { project_id?: number };
    const projectId = Number(projectIdRaw);
    if (!Number.isFinite(projectId) || projectId < 0) {
      return reply.code(400).send({ code: 400, data: null, message: 'Invalid project_id' });
    }
    try {
      const plugins = await listProjectContentSources(projectId, email);
      return { code: 0, data: { plugins }, message: '' };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });

  // POST /api/project/set_content_sources
  fastify.post('/set_content_sources', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const body = request.body as { project_id?: number; plugins?: unknown };
    const projectId = Number(body.project_id);
    if (!Number.isFinite(projectId) || projectId < 0) {
      return reply.code(400).send({ code: 400, data: null, message: 'Invalid project_id' });
    }
    try {
      await replaceProjectContentSources(projectId, email, body.plugins);
      return { code: 0, data: { ok: true }, message: '' };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });
}