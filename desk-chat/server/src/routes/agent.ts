import { FastifyInstance } from 'fastify';
import Agents from '../models/agents';

export async function agentRoutes(fastify: FastifyInstance) {
  // POST /api/agent/add_agent
  fastify.post('/add_agent', async (request) => {
    const email = request.userEmail;
    const body = request.body as any;
    const { avatar, type, name, description, introduce, instruction, tools = [], agents = [], visibility = 'private', status = 'active', version = '1.0', dataAsContext = false, tags = [], acitions = [] } = body;

    if (!name || !description || !instruction) {
      return { code: 1, data: null, message: 'Name, description and instruction are required' };
    }

    const agent = await Agents.create({
      avatar, type, name, description, introduce, instruction, tools, agents,
      visibility, status, version, dataAsContext, tags, acitions, owner: email,
    });

    return { code: 0, data: agent, message: '' };
  });

  fastify.get('/add_agent', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/agent/get_agent
  fastify.post('/get_agent', async (request) => {
    const email = request.userEmail;
    const { id } = request.body as any;
    const item = await Agents.findOne({ where: { id, owner: email } });
    return { code: 0, data: item, message: '' };
  });

  fastify.get('/get_agent', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/agent/get_agents
  fastify.post('/get_agents', async (request) => {
    const email = request.userEmail;
    const { type } = request.body as any;
    const list = await Agents.findAll({ where: { type, owner: email } });
    return { code: 0, data: list, message: '' };
  });

  fastify.get('/get_agents', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/agent/remove_agent
  fastify.post('/remove_agent', async (request) => {
    const { id } = request.body as any;
    const deletedRows = await Agents.destroy({ where: { id } });
    return { code: 0, data: deletedRows, message: 'delete success' };
  });

  fastify.get('/remove_agent', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/agent/update_agent
  fastify.post('/update_agent', async (request) => {
    const body = request.body as any;
    const { id, name, description, instruction, introduce, tools = [], agents = [], visibility = 'private', status = 'active', version = '1.0', dataAsContext = false, tags = [], acitions = [] } = body;

    if (!name || !description || !instruction) {
      return { code: 1, data: null, message: 'Name, description and instruction are required' };
    }

    const email = request.userEmail;
    const updatedRows = await Agents.update({
      name, description, instruction, introduce, tools, agents,
      visibility, status, version, dataAsContext, tags, acitions, owner: email,
    }, { where: { id } });

    return { code: 0, data: updatedRows, message: '' };
  });

  fastify.get('/update_agent', async () => ({ code: 0, data: '', message: '' }));
}
