import { FastifyInstance } from 'fastify';
import { regist } from '../service/user';

export async function registRoutes(fastify: FastifyInstance) {
  fastify.post('/', async (request) => {
    const { email } = request.body as any;
    const data = await regist(email);
    return { code: 0, data };
  });

  fastify.get('/', async (request) => {
    const { email } = request.query as any;
    const data = await regist(email);
    return { code: 0, data, message: '' };
  });
}
