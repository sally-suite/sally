import { FastifyInstance } from 'fastify';
import { insertAccessKey } from '../service/access';
import { iniDatabase } from '../service/database';
import { verifyLicense } from '../utils/license';

export async function authRoutes(fastify: FastifyInstance) {
  fastify.post('/login', async (request, reply) => {
    await iniDatabase();
    const { licenseKey } = request.body as any;

    const result = await verifyLicense(licenseKey);
    if (result.valid) {
      await insertAccessKey('empty', licenseKey);
      return reply.code(200).send({
        code: 0,
        data: '',
        message: '',
      });
    }
    return reply.code(401).send({
      code: 401,
      message: result.reason || result.error,
    });
  });

  fastify.get('/login', async () => {
    return { code: 0, data: '', message: '' };
  });
}
