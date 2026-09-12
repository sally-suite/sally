import { FastifyInstance } from 'fastify';
import { Op } from 'sequelize';
import Agents from '../models/agents';
import AgentStore from '../models/agent_store';
import { getBuiltinCatalog } from '../constants/builtin-agents';
import { BUILTIN_AGENT_DEFAULTS } from '../constants/builtin-agent-defaults';

/**
 * Admin Agent-management routes. Registered inside the admin plugin so they
 * inherit the /api/admin/* isAdmin guard (see routes/admin.ts).
 *
 * Agents themselves are stored in the `agents` table (created on the client
 * side or by admins here). The `agent_stores` table is the marketplace listing
 * that carries the review lifecycle:
 *   pending -> approved (上架/全局) | rejected (驳回), plus deprecated (下架).
 */
export async function registerAdminAgentRoutes(fastify: FastifyInstance) {
  // ── Built-in agent overrides (内置智能体定制) ─────────────────────────
  // GET/POST /api/admin/agents/builtin_catalog
  //   returns the built-in agent catalog (per docType, default fields) joined
  //   with any existing admin override row (is_builtin=true).
  fastify.post('/agents/builtin_catalog', async (request) => {
    const body = (request.body as any) || {};
    const type = (body.type || 'doc').toString();
    const catalog = getBuiltinCatalog(type);

    const overrides = await Agents.findAll({
      where: { isBuiltin: true, type },
      order: [['updatedAt', 'DESC']],
    });
    const overrideByKey = new Map<string, any>();
    for (const o of overrides) {
      overrideByKey.set(`${(o as any).type}:${(o as any).action}`, o);
    }

    const list = catalog.map((meta) => {
      const override = overrideByKey.get(`${meta.type}:${meta.action}`);
      const defaults = BUILTIN_AGENT_DEFAULTS[`${meta.type}:${meta.action}`] || null;
      return {
        ...meta,
        // 从客户端插件提取的默认值（instruction / introduce / tools），
        // 管理端据此预填表单，管理员可在默认值基础上修改后保存覆盖。
        defaultInstruction: defaults?.instruction ?? '',
        defaultIntroduce: defaults?.introduce ?? '',
        defaultTools: defaults?.tools ?? meta.tools ?? [],
        override: override
          ? {
              id: override.id,
              // 空字符串原样返回（管理员显式保存的"清空"），不要回退成默认值
              name: (override as any).name ?? null,
              avatar: (override as any).avatar ?? null,
              description: (override as any).description ?? null,
              introduce: (override as any).introduce ?? null,
              instruction: (override as any).instruction ?? null,
              tools: (override as any).tools ?? [],
            }
          : null,
      };
    });

    return { code: 0, data: { type, list }, message: '' };
  });
  fastify.get('/agents/builtin_catalog', async () => ({ code: 0, data: { type: 'doc', list: [] }, message: '' }));

  // POST /api/admin/agents/save_builtin - create/update a built-in agent override.
  // Empty string fields mean "use the built-in default" (client keeps default).
  fastify.post('/agents/save_builtin', async (request) => {
    const body = (request.body as any) || {};
    const {
      id, type, action, name, avatar, description, introduce, instruction, tools,
    } = body;

    if (!type || !action) {
      return { code: 1, data: null, message: 'type and action are required' };
    }

    const payload: any = { isBuiltin: true, visibility: 'public', status: 'active' };
    if (name !== undefined) payload.name = name;
    if (avatar !== undefined) payload.avatar = avatar;
    if (description !== undefined) payload.description = description;
    if (introduce !== undefined) payload.introduce = introduce;
    if (instruction !== undefined) payload.instruction = instruction;
    if (tools !== undefined) payload.tools = Array.isArray(tools) ? tools : [];

    let agent: any;
    if (id) {
      agent = await Agents.findOne({ where: { id, isBuiltin: true } });
      if (!agent) {
        return { code: 1, data: null, message: 'Override not found' };
      }
      await agent.update(payload);
    } else {
      agent = await Agents.findOne({ where: { type, action, isBuiltin: true } });
      if (agent) {
        await agent.update(payload);
      } else {
        agent = await Agents.create({
          ...payload,
          type,
          action,
          agents: [],
          tags: [],
          acitions: [],
          version: '1.0',
          dataAsContext: false,
          owner: request.userEmail || 'admin',
        });
      }
    }

    return { code: 0, data: agent, message: 'Saved' };
  });
  fastify.get('/agents/save_builtin', async () => ({ code: 0, data: null, message: '' }));

  // POST /api/admin/agents/remove_builtin - delete a built-in agent override
  // (falls back to the built-in defaults).
  fastify.post('/agents/remove_builtin', async (request) => {
    const body = (request.body as any) || {};
    const { id } = body;
    if (!id) {
      return { code: 1, data: null, message: 'id is required' };
    }
    const deletedRows = await Agents.destroy({ where: { id, isBuiltin: true } });
    return { code: 0, data: deletedRows, message: 'Removed' };
  });
  fastify.get('/agents/remove_builtin', async () => ({ code: 0, data: 0, message: '' }));

  // POST /api/admin/agents/get_agents - list agents with their store-listing status
  fastify.post('/agents/get_agents', async (request) => {
    const body = (request.body as any) || {};
    const keyword = (body.keyword || '').toString().trim();
    const status = (body.status || '').toString().trim(); // '' | 'pending' | 'approved' | 'rejected' | 'deprecated'
    const source = (body.source || '').toString().trim();  // '' | 'official' | 'user'
    const offset = Math.max(0, Number(body.offset) || 0);
    const limit = Math.min(Math.max(1, Number(body.limit) || 100), 500);

    const listings = await AgentStore.findAll({});
    const listingByAgentId = new Map<number, any>();
    for (const l of listings) {
      listingByAgentId.set((l as any).agentId, l);
    }

    const where: any = {};
    // Built-in override rows (is_builtin=true) are managed on the dedicated
    // "内置智能体定制" page; exclude them from the generic agent list.
    where.isBuiltin = false;
    if (keyword) {
      where[Op.or] = [
        { name: { [Op.like]: '%' + keyword + '%' } },
        { description: { [Op.like]: '%' + keyword + '%' } },
        { owner: { [Op.like]: '%' + keyword + '%' } },
      ];
    }

    const { rows } = await Agents.findAndCountAll({
      where,
      order: [
        ['updatedAt', 'DESC'],
        ['createdAt', 'DESC'],
      ],
      limit: 1000,
      offset: 0,
    });

    let list = rows.map((agent: any) => {
      const listing = listingByAgentId.get(agent.id);
      return {
        ...agent.toJSON(),
        listingStatus: listing ? listing.status : '',
        isOfficial: listing ? listing.isOfficial : false,
        storeId: listing ? listing.id : null,
        categories: listing ? listing.categories : [],
        storeVersion: listing ? listing.version : agent.version,
        installCount: listing ? listing.installCount : 0,
        reviewComment: listing ? listing.reviewComment : null,
        reviewedBy: listing ? listing.reviewedBy : null,
        reviewedAt: listing ? listing.reviewedAt : null,
      };
    });

    if (status === 'unlisted') {
      // '' 是"全部"的哨兵值，未上架（无商店记录）需要单独的过滤值
      list = list.filter((a: any) => !a.listingStatus);
    } else if (status) {
      list = list.filter((a: any) => a.listingStatus === status);
    }
    if (source === 'official') {
      list = list.filter((a: any) => a.isOfficial);
    } else if (source === 'user') {
      list = list.filter((a: any) => !a.isOfficial);
    }

    const total = list.length;
    list = list.slice(offset, offset + limit);

    return { code: 0, data: { list, total }, message: '' };
  });
  fastify.get('/agents/get_agents', async () => ({ code: 0, data: { list: [], total: 0 }, message: '' }));

  // POST /api/admin/agents/add_agent - create an agent (optionally publish to store)
  fastify.post('/agents/add_agent', async (request) => {
    const body = (request.body as any) || {};
    const {
      avatar, type, name, description, introduce, instruction,
      tools = [], agents = [], visibility = 'private', status = 'active',
      version = '1.0', dataAsContext = false, tags = [], categories = [],
      publishToStore = false,
    } = body;

    if (!name || !String(name).trim() || !description || !instruction) {
      return { code: 1, data: null, message: 'Name, description and instruction are required' };
    }

    const agent = await Agents.create({
      avatar: avatar || '🤖', type, name, description, introduce, instruction,
      tools, agents, visibility, status, version, dataAsContext, tags,
      acitions: [], owner: request.userEmail || 'admin',
    });

    if (publishToStore) {
      const listing = await AgentStore.create({
        agentId: agent.id,
        publisherId: null,
        publisherEmail: request.userEmail || 'admin',
        status: 'approved',
        isOfficial: true,
        categories,
        version: version || '1.0',
      });
      await Agents.update({ visibility: 'public' }, { where: { id: agent.id } });
      return {
        code: 0,
        data: { ...agent.toJSON(), storeId: listing.id, listingStatus: 'approved', isOfficial: true },
        message: 'Created & published',
      };
    }

    return { code: 0, data: agent, message: 'Created' };
  });
  fastify.get('/agents/add_agent', async () => ({ code: 0, data: null, message: '' }));

  // POST /api/admin/agents/update_agent - update an agent by id
  fastify.post('/agents/update_agent', async (request) => {
    const body = (request.body as any) || {};
    const {
      id, avatar, name, type, description, introduce, instruction,
      tools, agents, visibility, status, version, dataAsContext, tags,
    } = body;

    if (!id) {
      return { code: 1, data: null, message: 'id is required' };
    }
    const found = await Agents.findByPk(id);
    if (!found) {
      return { code: 1, data: null, message: 'Agent not found' };
    }

    const payload: any = {};
    if (avatar !== undefined) payload.avatar = avatar;
    if (name !== undefined) payload.name = name;
    if (type !== undefined) payload.type = type;
    if (description !== undefined) payload.description = description;
    if (introduce !== undefined) payload.introduce = introduce;
    if (instruction !== undefined) payload.instruction = instruction;
    if (tools !== undefined) payload.tools = tools;
    if (agents !== undefined) payload.agents = agents;
    if (visibility !== undefined) payload.visibility = visibility;
    if (status !== undefined) payload.status = status;
    if (version !== undefined) payload.version = version;
    if (dataAsContext !== undefined) payload.dataAsContext = dataAsContext;
    if (tags !== undefined) payload.tags = tags;

    await found.update(payload);
    return { code: 0, data: found, message: 'Updated' };
  });
  fastify.get('/agents/update_agent', async () => ({ code: 0, data: null, message: '' }));

  // POST /api/admin/agents/remove_agent - delete an agent and its listing
  fastify.post('/agents/remove_agent', async (request) => {
    const body = (request.body as any) || {};
    const { id } = body;
    if (!id) {
      return { code: 1, data: null, message: 'id is required' };
    }
    const agent = await Agents.findByPk(id);
    if (!agent) {
      return { code: 1, data: null, message: 'Agent not found' };
    }
    await AgentStore.destroy({ where: { agentId: id } });
    await Agents.destroy({ where: { id } });
    return { code: 0, data: 1, message: 'Deleted' };
  });
  fastify.get('/agents/remove_agent', async () => ({ code: 0, data: 0, message: '' }));

  // POST /api/admin/agents/approve_agent - approve (publish to store / make global)
  fastify.post('/agents/approve_agent', async (request) => {
    const body = (request.body as any) || {};
    const { id, reviewComment } = body;
    if (!id) {
      return { code: 1, data: null, message: 'id is required' };
    }
    const agent = await Agents.findByPk(id);
    if (!agent) {
      return { code: 1, data: null, message: 'Agent not found' };
    }

    const [listing] = await AgentStore.findOrCreate({
      where: { agentId: id },
      defaults: {
        publisherId: null,
        publisherEmail: (agent as any).owner || request.userEmail,
        status: 'approved',
        isOfficial: false,
        version: (agent as any).version || '1.0',
      },
    });

    await listing.update({
      status: 'approved',
      // isOfficial is only set explicitly on admin creation (add_agent with
      // publishToStore); do NOT derive it from owner===reviewer, or an admin
      // approving their own user submission would be mislabeled as official.
      isOfficial: listing.isOfficial,
      reviewedBy: request.userEmail || '',
      reviewedAt: new Date(),
      reviewComment: reviewComment || listing.reviewComment || null,
      version: (agent as any).version || listing.version || '1.0',
    });

    await Agents.update({ visibility: 'public' }, { where: { id } });
    return { code: 0, data: listing, message: 'Approved & published' };
  });
  fastify.get('/agents/approve_agent', async () => ({ code: 0, data: null, message: '' }));

  // POST /api/admin/agents/reject_agent - reject a pending submission
  fastify.post('/agents/reject_agent', async (request) => {
    const body = (request.body as any) || {};
    const { id, reviewComment } = body;
    if (!id) {
      return { code: 1, data: null, message: 'id is required' };
    }
    let listing = await AgentStore.findOne({ where: { agentId: id } });
    if (!listing) {
      listing = await AgentStore.create({
        agentId: id,
        status: 'rejected',
        isOfficial: false,
        publisherEmail: request.userEmail || 'admin',
      });
    }
    await listing.update({
      status: 'rejected',
      reviewedBy: request.userEmail || '',
      reviewedAt: new Date(),
      reviewComment: reviewComment || listing.reviewComment || null,
    });
    return { code: 0, data: listing, message: 'Rejected' };
  });
  fastify.get('/agents/reject_agent', async () => ({ code: 0, data: null, message: '' }));

  // POST /api/admin/agents/unpublish_agent - unpublish / take down from the store
  fastify.post('/agents/unpublish_agent', async (request) => {
    const body = (request.body as any) || {};
    const { id } = body;
    if (!id) {
      return { code: 1, data: null, message: 'id is required' };
    }
    const listing = await AgentStore.findOne({ where: { agentId: id } });
    if (!listing) {
      return { code: 1, data: null, message: 'Agent is not published' };
    }
    await listing.update({
      status: 'deprecated',
      reviewedBy: request.userEmail || '',
      reviewedAt: new Date(),
    });
    await Agents.update({ visibility: 'private' }, { where: { id } });
    return { code: 0, data: listing, message: 'Unpublished' };
  });
  fastify.get('/agents/unpublish_agent', async () => ({ code: 0, data: null, message: '' }));
}
