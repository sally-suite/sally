import { FastifyInstance } from 'fastify';
import UserPrompts from '../models/user_prompts';

export async function promptsRoutes(fastify: FastifyInstance) {
  // POST /api/prompts/add_prompt
  fastify.post('/add_prompt', async (request) => {
    const email = request.userEmail;
    console.log('add_prompt request body:',typeof request.body, request.body);
    const { id, name, prompt, type } = request.body as any;
    if (!prompt) {
      return { code: 1, data: null, message: 'prompt is required' };
    }
    if (id) {
      await UserPrompts.update({ name, prompt }, { where: { id } });
    }
    const [result] = await UserPrompts.findOrCreate({
      where: { type, name, email, prompt },
      defaults: { type, name, email, prompt },
    });
    return { code: 0, data: result, message: '' };
  });

  fastify.get('/add_prompt', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/prompts/get_prompts
  // 返回用户自己的提示词，以及管理员维护的官方提示词（is_official = true）
  fastify.post('/get_prompts', async (request) => {
    const userEmail = request.userEmail;
    const { type } = request.body as any;
    const { Op } = require('sequelize') as typeof import('sequelize');
    const list = await UserPrompts.findAll({
      where: {
        type,
        [Op.or]: [{ email: userEmail }, { isOfficial: true }],
      },
      order: [['isOfficial', 'DESC'], ['order', 'ASC'], ['updatedAt', 'DESC']],
    });
    return { code: 0, data: list, message: '' };
  });

  fastify.get('/get_prompts', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/prompts/remove_prompt
  fastify.post('/remove_prompt', async (request) => {
    const email = request.userEmail;
    const { id } = request.body as any;
    const deletedRows = await UserPrompts.destroy({ where: { id, email } });
    return { code: 0, data: deletedRows, message: 'delete success' };
  });

  fastify.get('/remove_prompt', async () => ({ code: 0, data: '', message: '' }));
}
