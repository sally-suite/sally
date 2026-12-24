import { FastifyInstance } from 'fastify';
import { Op } from 'sequelize';
import Agents from '../models/agents';
import AgentStore from '../models/agent_store';
import UserAgent from '../models/user_agents';
import User from '../models/users';

/**
 * Resolve the current user's id (users.id is a UUID). Tokens issued after the
 * `userId` claim was added carry it directly; older tokens fall back to a
 * lookup by email.
 */
async function resolveUserId(request: any): Promise<string> {
  if (request.userId) return request.userId;
  const email = request.userEmail;
  if (!email) return '';
  const user = await User.findOne({ where: { email } });
  return user ? user.id : '';
}

export async function agentRoutes(fastify: FastifyInstance) {
  // GET/POST /api/agent/builtin_configs - return admin-configured built-in
  // agent overrides for a docType. The client fetches these at startup and
  // merges them onto the built-in plugin instances. Returns an empty list when
  // nothing is configured (or the endpoint is absent on non-enterprise backends
  // → 404, which the client treats as "no override").
  fastify.post('/builtin_configs', async (request) => {
    const body = (request.body as any) || {};
    const { type } = body;
    const list = await Agents.findAll({
      where: { isBuiltin: true, visibility: 'public', status: 'active', type },
      order: [['updatedAt', 'DESC']],
    });
    // The endpoint is in the auth public whitelist so that document workspace
    // guests (no JWT) still see the admin-overridden agent display name in the
    // chat gate / roster. For anonymous callers only return presentation
    // fields — prompts / instructions / tools stay behind authentication.
    if (!request.userEmail) {
      const SAFE_FIELDS = ['id', 'name', 'avatar', 'description', 'action', 'type'];
      return {
        code: 0,
        data: list.map((a) => Object.fromEntries(
          SAFE_FIELDS.map((f) => [f, (a as any).get ? (a as any).get(f) : (a as any)[f]]),
        )),
        message: '',
      };
    }
    return { code: 0, data: list, message: '' };
  });
  fastify.get('/builtin_configs', async () => ({ code: 0, data: [], message: '' }));

  // POST /api/agent/publish - submit an owned agent to the marketplace for review
  fastify.post('/publish', async (request) => {
    const email = request.userEmail;
    const body = (request.body as any) || {};
    const { id, categories = [], version } = body;

    if (!id) {
      return { code: 1, data: null, message: 'id is required' };
    }
    const agent = await Agents.findOne({ where: { id, owner: email } });
    if (!agent) {
      return { code: 1, data: null, message: 'Agent not found or not owned by you' };
    }

    const agentVersion = version || (agent as any).version || '1.0';
    const [listing, created] = await AgentStore.findOrCreate({
      where: { agentId: id },
      defaults: {
        publisherId: null,
        publisherEmail: email,
        status: 'pending',
        isOfficial: false,
        categories,
        version: agentVersion,
      },
    });

    if (!created) {
      await listing.update({ status: 'pending', categories, version: agentVersion });
    }

    return {
      code: 0,
      data: listing,
      message: created ? 'Submitted for review' : 'Resubmitted for review',
    };
  });

  fastify.get('/publish', async () => ({ code: 0, data: '', message: '' }));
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

    // Record ownership so installed agents and created agents can be told
    // apart (and so uninstall can never remove an owned agent).
    const userId = await resolveUserId(request);
    if (userId) {
      await UserAgent.findOrCreate({
        where: { userId, agentId: (agent as any).id },
        defaults: { role: 'owner' },
      });
    }

    return { code: 0, data: agent, message: '' };
  });

  fastify.get('/add_agent', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/agent/get_agent - visible to the owner OR any user who installed it
  fastify.post('/get_agent', async (request) => {
    const email = request.userEmail;
    const { id } = request.body as any;
    const userId = await resolveUserId(request);
    const agent: any = await Agents.findOne({ where: { id, isBuiltin: false } });
    if (!agent) {
      return { code: 1, data: null, message: 'Agent not found' };
    }
    const relation = userId
      ? await UserAgent.findOne({ where: { userId, agentId: id } })
      : null;
    const isOwner = (relation && relation.role === 'owner') || agent.owner === email;
    if (!isOwner && !relation) {
      return { code: 1, data: null, message: 'Agent not found or not accessible' };
    }
    return {
      code: 0,
      data: { ...agent.toJSON(), isMine: !!isOwner, installedByMe: relation?.role === 'user' },
      message: '',
    };
  });

  fastify.get('/get_agent', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/agent/get_agents - agents created by me + agents I installed,
  // merged into one list with markers.
  fastify.post('/get_agents', async (request) => {
    const email = request.userEmail;
    const { type } = request.body as any;
    const userId = await resolveUserId(request);
    if (!userId) {
      return { code: 0, data: [], message: '' };
    }

    // Every agent this user has a relation to (owner or user).
    const relations = await UserAgent.findAll({ where: { userId } });
    const agentIds = relations.map((r: any) => r.agentId);
    if (agentIds.length === 0) {
      return { code: 0, data: [], message: '' };
    }

    const baseWhere: any = { id: { [Op.in]: agentIds }, isBuiltin: false };
    if (type) baseWhere.type = type;

    const agents = await Agents.findAll({ where: baseWhere });

    // Store listings for official markers / publish status.
    const listings = await AgentStore.findAll({
      where: { agentId: { [Op.in]: agentIds } },
    });
    const listingByAgentId = new Map<number, any>();
    for (const l of listings) {
      listingByAgentId.set((l as any).agentId, l);
    }

    const relationByAgentId = new Map<number, any>();
    for (const r of relations) {
      relationByAgentId.set((r as any).agentId, r);
    }

    const list = agents
      .filter((a: any) => {
        const relation = relationByAgentId.get(a.id);
        // owner sees their agent regardless; installed users only see it
        // while it stays active.
        return relation?.role === 'owner' || (a as any).status === 'active';
      })
      .map((agent: any) => {
        const relation = relationByAgentId.get(agent.id);
        const listing = listingByAgentId.get(agent.id);
        return {
          ...agent.toJSON(),
          isMine: relation?.role === 'owner' || agent.owner === email,
          installedByMe: relation?.role === 'user',
          listingStatus: listing ? listing.status : '',
          isOfficial: listing ? listing.isOfficial : false,
        };
      });

    return { code: 0, data: list, message: '' };
  });

  fastify.get('/get_agents', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/agent/get_store_agents - browse the marketplace (approved listings)
  fastify.post('/get_store_agents', async (request) => {
    const body = (request.body as any) || {};
    const { type, keyword, category } = body;
    const offset = Math.max(0, Number(body.offset) || 0);
    const limit = Math.min(Math.max(1, Number(body.limit) || 30), 100);

    const listings = await AgentStore.findAll({
      where: { status: 'approved' },
      order: [['updatedAt', 'DESC']],
    });
    if (listings.length === 0) {
      return { code: 0, data: { list: [], total: 0 }, message: '' };
    }
    const agentIds = listings.map((l: any) => l.agentId);

    const where: any = {
      id: { [Op.in]: agentIds },
      isBuiltin: false,
      status: 'active',
      visibility: 'public',
    };
    if (type) where.type = type;
    if (keyword) {
      where[Op.or] = [
        { name: { [Op.like]: '%' + keyword + '%' } },
        { description: { [Op.like]: '%' + keyword + '%' } },
      ];
    }
    const agents = await Agents.findAll({ where });
    const agentById = new Map<number, any>();
    for (const a of agents) {
      agentById.set(a.id, a);
    }

    const userId = await resolveUserId(request);
    const relations = userId
      ? await UserAgent.findAll({ where: { userId, agentId: { [Op.in]: agentIds } } })
      : [];
    const relationByAgentId = new Map<number, any>();
    for (const r of relations) {
      relationByAgentId.set((r as any).agentId, r);
    }

    const list = listings
      .filter((l: any) => agentById.has(l.agentId))
      .filter((l: any) => {
        if (!category) return true;
        return (l.categories || []).includes(category);
      })
      .map((l: any) => {
        const agent = agentById.get(l.agentId);
        return {
          ...agent.toJSON(),
          storeId: l.id,
          listingStatus: l.status,
          isOfficial: l.isOfficial,
          categories: l.categories || [],
          installCount: l.installCount || 0,
          publisherEmail: l.publisherEmail,
          isMine: relationByAgentId.get(agent.id)?.role === 'owner' || agent.owner === request.userEmail,
          installedByMe: relationByAgentId.get(agent.id)?.role === 'user',
        };
      });

    return {
      code: 0,
      data: { list: list.slice(offset, offset + limit), total: list.length },
      message: '',
    };
  });

  fastify.get('/get_store_agents', async () => ({ code: 0, data: { list: [], total: 0 }, message: '' }));

  // POST /api/agent/install_agent - install a published agent
  fastify.post('/install_agent', async (request) => {
    const { id } = request.body as any;
    if (!id) {
      return { code: 1, data: null, message: 'id is required' };
    }
    const userId = await resolveUserId(request);
    if (!userId) {
      return { code: 1, data: null, message: 'User not resolved' };
    }
    const agent: any = await Agents.findOne({ where: { id, isBuiltin: false } });
    if (!agent || agent.status !== 'active' || agent.visibility !== 'public') {
      return { code: 1, data: null, message: 'Agent is not available for install' };
    }
    const listing = await AgentStore.findOne({ where: { agentId: id } });
    if (!listing || listing.status !== 'approved') {
      return { code: 1, data: null, message: 'Agent is not published' };
    }

    const [, created] = await UserAgent.findOrCreate({
      where: { userId, agentId: id },
      defaults: { role: 'user' },
    });
    if (created) {
      await listing.increment('installCount');
    }
    return {
      code: 0,
      data: { ...agent.toJSON(), installedByMe: true, isMine: false },
      message: created ? 'Installed' : 'Already installed',
    };
  });

  fastify.get('/install_agent', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/agent/uninstall_agent - remove an installed agent (owners must
  // use remove_agent instead).
  fastify.post('/uninstall_agent', async (request) => {
    const { id } = request.body as any;
    if (!id) {
      return { code: 1, data: null, message: 'id is required' };
    }
    const userId = await resolveUserId(request);
    if (!userId) {
      return { code: 1, data: null, message: 'User not resolved' };
    }
    const relation: any = await UserAgent.findOne({ where: { userId, agentId: id } });
    if (!relation) {
      return { code: 1, data: null, message: 'You have not installed this agent' };
    }
    if (relation.role === 'owner') {
      return { code: 1, data: null, message: 'Use remove_agent to delete your own agent' };
    }
    await relation.destroy();
    await AgentStore.increment('installCount', {
      by: -1,
      where: { agentId: id, installCount: { [Op.gt]: 0 } },
    });
    return { code: 0, data: 1, message: 'Uninstalled' };
  });

  fastify.get('/uninstall_agent', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/agent/remove_agent - delete an agent I own
  fastify.post('/remove_agent', async (request) => {
    const { id } = request.body as any;
    const email = request.userEmail;
    if (!id) {
      return { code: 1, data: null, message: 'id is required' };
    }
    const agent: any = await Agents.findOne({ where: { id, isBuiltin: false } });
    if (!agent) {
      return { code: 1, data: null, message: 'Agent not found' };
    }
    const userId = await resolveUserId(request);
    const relation = userId
      ? await UserAgent.findOne({ where: { userId, agentId: id, role: 'owner' } })
      : null;
    if (!relation && agent.owner !== email) {
      return { code: 1, data: null, message: 'Not allowed to delete this agent' };
    }
    await AgentStore.destroy({ where: { agentId: id } });
    await UserAgent.destroy({ where: { agentId: id } });
    await Agents.destroy({ where: { id } });
    return { code: 0, data: 1, message: 'delete success' };
  });

  fastify.get('/remove_agent', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/agent/update_agent - update an agent I own
  fastify.post('/update_agent', async (request) => {
    const body = request.body as any;
    const { id, name, description, instruction, introduce, tools = [], agents = [], visibility = 'private', status = 'active', version = '1.0', dataAsContext = false, tags = [], acitions = [] } = body;

    if (!id) {
      return { code: 1, data: null, message: 'id is required' };
    }
    if (!name || !description || !instruction) {
      return { code: 1, data: null, message: 'Name, description and instruction are required' };
    }

    const email = request.userEmail;
    const agent: any = await Agents.findOne({ where: { id, isBuiltin: false } });
    if (!agent) {
      return { code: 1, data: null, message: 'Agent not found' };
    }
    const userId = await resolveUserId(request);
    const relation = userId
      ? await UserAgent.findOne({ where: { userId, agentId: id, role: 'owner' } })
      : null;
    if (!relation && agent.owner !== email) {
      return { code: 1, data: null, message: 'Not allowed to update this agent' };
    }

    // Note: `owner` is intentionally NOT overwritten here.
    const updatedRows = await Agents.update({
      name, description, instruction, introduce, tools, agents,
      visibility, status, version, dataAsContext, tags, acitions,
    }, { where: { id } });

    return { code: 0, data: updatedRows, message: '' };
  });

  fastify.get('/update_agent', async () => ({ code: 0, data: '', message: '' }));
}
