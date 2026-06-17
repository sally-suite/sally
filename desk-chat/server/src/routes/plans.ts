import { FastifyInstance } from 'fastify';
import Models from '../models/user_plans';

export async function plansRoutes(fastify: FastifyInstance) {
  // GET /api/plans
  fastify.get('/', async () => ({ code: 0, data: [], message: '' }));

  // POST /api/plans/add_plan
  fastify.post('/add_plan', async (request) => {
    const email = request.headers['email'] || request.headers['user-email'] || '';
    const { name, tasks = [] } = request.body as any;
    if (!name) {
      return { code: 1, data: null, message: 'name is required' };
    }
    const [result] = await Models.findOrCreate({
      where: { email, name },
      defaults: { email, name, tasks: JSON.stringify(tasks) },
    });
    return { code: 0, data: result, message: '' };
  });

  fastify.get('/add_plan', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/plans/get_plan
  fastify.post('/get_plan', async (request) => {
    const { id } = request.body as any;
    const plan = await Models.findOne({ where: { id } });
    if (!plan) {
      return { code: 1, data: '', message: 'Plan not found' };
    }
    const result = { ...plan.dataValues, tasks: JSON.parse(plan.dataValues.tasks || '[]') };
    return { code: 0, data: result, message: '' };
  });

  fastify.get('/get_plan', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/plans/get_plans
  fastify.post('/get_plans', async (request) => {
    const userEmail = request.headers['email'] || request.headers['user-email'] || '';
    const list = await Models.findAll({ where: { email: userEmail } });
    const result = list.map(({ dataValues }) => ({
      ...dataValues,
      tasks: JSON.parse(dataValues.tasks || '[]'),
    }));
    return { code: 0, data: result, message: '' };
  });

  fastify.get('/get_plans', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/plans/remove_plan
  fastify.post('/remove_plan', async (request) => {
    const email = request.headers['email'] || request.headers['user-email'] || '';
    const { id } = request.body as any;
    const deletedRows = await Models.destroy({ where: { id, email } });
    return { code: 0, data: deletedRows, message: 'delete success' };
  });

  fastify.get('/remove_plan', async () => ({ code: 0, data: '', message: '' }));
}
