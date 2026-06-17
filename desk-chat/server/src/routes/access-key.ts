import { FastifyInstance } from 'fastify';
import { getAccessKey, insertAccessKey } from '../service/access';

function getEmail(request: any): string {
  const email = request.headers['email'] || request.headers['user-email'] || '';
  return typeof email === 'string' ? email : email[0] || '';
}

export async function accessKeyRoutes(fastify: FastifyInstance) {
  // POST /api/access-key/add
  fastify.post('/add', async (request) => {
    const email = getEmail(request);
    const { key } = request.body as any;
    if (!key) {
      return { code: 1, data: null, message: 'key is required' };
    }
    await insertAccessKey(email, key);
    return { code: 0, data: null, message: 'Access key added successfully' };
  });

  fastify.get('/add', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/access-key/get
  fastify.post('/get', async (request) => {
    const email = getEmail(request);
    const key = await getAccessKey(email);
    return { code: 0, data: key, message: '' };
  });

  fastify.get('/get', async () => ({ code: 0, data: '', message: '' }));
}
