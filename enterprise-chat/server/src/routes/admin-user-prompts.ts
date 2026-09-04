import { FastifyInstance } from 'fastify';
import { Op, col } from 'sequelize';
import UserPrompts from '../models/user_prompts';

/**
 * 用户快捷提示词管理路由。注册在 admin 插件内，
 * 继承 /api/admin/* 的 isAdmin 守卫（见 routes/admin.ts）。
 * 管理员可以查看/创建/修改/删除所有用户创建的提示词，
 * 创建的提示词标记为 isOfficial=true，对所有 C 端用户可见。
 */
export async function registerAdminUserPromptRoutes(fastify: FastifyInstance) {
    // POST /api/admin/user-prompts/list - 提示词列表（支持 type/agent/email/isOfficial/keyword 过滤）
    fastify.post('/user-prompts/list', async (request) => {
        const body = (request.body as any) || {};
        const keyword = (body.keyword || '').toString().trim();
        const type = (body.type || '').toString().trim();
        const agent = (body.agent || '').toString().trim();
        const email = (body.email || '').toString().trim();
        const isOfficial = body.isOfficial;
        const offset = Math.max(0, Number(body.offset) || 0);
        const limit = Math.min(Math.max(1, Number(body.limit) || 50), 500);

        const where: any = {};
        if (type) where.type = type;
        if (agent) where.agent = agent;
        if (email) where.email = { [Op.like]: '%' + email + '%' };
        if (isOfficial === true || isOfficial === 'true') where.isOfficial = true;
        if (isOfficial === false || isOfficial === 'false') {
            where[Op.or] = [{ isOfficial: false }, { isOfficial: null }];
        }
        if (keyword) {
            where[Op.or] = [
                ...(where[Op.or] || []),
                { name: { [Op.like]: '%' + keyword + '%' } },
                { description: { [Op.like]: '%' + keyword + '%' } },
                { prompt: { [Op.like]: '%' + keyword + '%' } },
            ];
        }

        const { rows, count } = await UserPrompts.findAndCountAll({
            where,
            order: [['order', 'ASC'], ['updatedAt', 'DESC']],
            limit,
            offset,
        });

        // distinct 过滤项供前端下拉使用
        const [types, agents] = await Promise.all([
            UserPrompts.findAll({ attributes: [[col('type'), 'value']], where: { type: { [Op.ne]: null } }, group: ['type'], raw: true }),
            UserPrompts.findAll({ attributes: [[col('agent'), 'value']], where: { agent: { [Op.ne]: null } }, group: ['agent'], raw: true }),
        ]);

        return { code: 0, data: { list: rows, total: count, facets: { types: types.map((r: any) => r.value), agents: agents.map((r: any) => r.value) } }, message: '' };
    });

    fastify.get('/user-prompts/list', async () => ({ code: 0, data: { list: [], total: 0, facets: { types: [], agents: [] } }, message: '' }));

    // POST /api/admin/user-prompts/save - 新建或更新（传 id 更新）
    fastify.post('/user-prompts/save', async (request) => {
        const body = (request.body as any) || {};
        const { id, type, agent, email, isOfficial } = body;
        const name = (body.name || '').toString().trim();
        const prompt = (body.prompt || '').toString();
        const description = (body.description || '').toString();
        const order = Number(body.order) || 0;

        if (!name) return { code: 1, data: null, message: 'name is required' };
        if (!prompt.trim()) return { code: 1, data: null, message: 'prompt is required' };

        const values: any = {
            type: type || null,
            name,
            description,
            agent: agent || null,
            prompt,
            email: email || null,
            order,
            // 管理端默认官方；仅当显式传 false 时才标记为非官方（用户提示词）
            isOfficial: isOfficial === false || isOfficial === 'false' ? false : true,
        };

        try {
            if (id) {
                const row = await UserPrompts.findByPk(Number(id));
                if (!row) return { code: 1, data: null, message: 'Prompt not found' };
                await row.update(values);
                return { code: 0, data: row, message: 'Updated' };
            }
            const created = await UserPrompts.create(values);
            return { code: 0, data: created, message: 'Created' };
        } catch (err: any) {
            return { code: 1, data: null, message: err?.message || 'Failed to save user prompt' };
        }
    });

    fastify.get('/user-prompts/save', async () => ({ code: 0, data: null, message: '' }));

    // POST /api/admin/user-prompts/remove - 删除
    fastify.post('/user-prompts/remove', async (request) => {
        const { id } = (request.body as any) || {};
        if (!id) return { code: 1, data: null, message: 'id is required' };
        await UserPrompts.destroy({ where: { id: Number(id) } });
        return { code: 0, data: 1, message: 'Deleted' };
    });

    fastify.get('/user-prompts/remove', async () => ({ code: 0, data: 0, message: '' }));
}