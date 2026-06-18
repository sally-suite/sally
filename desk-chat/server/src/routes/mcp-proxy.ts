import { FastifyInstance } from 'fastify';
import { getAccessKey } from '../service/access';
import { verifyLicense } from '../utils/license';
import { SYSTEM_ACTIVATION_KEY } from '../plugins/auth';

export async function mcpProxyRoutes(fastify: FastifyInstance) {
  // POST /api/mcp_proxy/check_state
  fastify.post('/check_state', async (request, reply) => {
    const token = await getAccessKey(SYSTEM_ACTIVATION_KEY);
    if (!token) {
      return reply.code(401).send({ code: 401, data: '', message: 'access key error' });
    }
    const result = await verifyLicense(token);
    if (result.valid) {
      return {
        code: 0,
        data: {
          type: 1,
          state: 'paid',
          email: 'anonym@desk.chat',
          version: 'forever',
          interval: 'day',
          points: 999999,
          exp: Date.now() + 999999999,
          key: token,
        },
      };
    }
    return reply.code(401).send({ code: 401, message: result.reason });
  });

  fastify.get('/check_state', async () => ({ code: 0, data: '', message: '' }));
}
