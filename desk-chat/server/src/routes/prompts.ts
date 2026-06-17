import { FastifyInstance } from 'fastify';
import UserPrompts from '../models/user_prompts';

export async function promptsRoutes(fastify: FastifyInstance) {
  // POST /api/prompts/add_prompt
  fastify.post('/add_prompt', async (request) => {
    const email = request.headers['email'] || request.headers['user-email'] || '';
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
  fastify.post('/get_prompts', async (request) => {
    const userEmail = request.headers['email'] || request.headers['user-email'] || '';
    const { type } = request.body as any;
    const list = await UserPrompts.findAll({ where: { type, email: userEmail } });
    return { code: 0, data: list, message: '' };
  });

  fastify.get('/get_prompts', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/prompts/remove_prompt
  fastify.post('/remove_prompt', async (request) => {
    const email = request.headers['email'] || request.headers['user-email'] || '';
    const { id } = request.body as any;
    const deletedRows = await UserPrompts.destroy({ where: { id, email } });
    return { code: 0, data: deletedRows, message: 'delete success' };
  });

  fastify.get('/remove_prompt', async () => ({ code: 0, data: '', message: '' }));
}
