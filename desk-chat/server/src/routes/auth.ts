import { FastifyInstance, FastifyRequest } from 'fastify';
import { insertAccessKey } from '../service/access';
import { iniDatabase } from '../service/database';
import { verifyLicense } from '../utils/license';

// System-wide activation — stored under a fixed key, not per-user
const SYSTEM_ACTIVATION_KEY = '__system_activation__';

export async function authRoutes(fastify: FastifyInstance) {
  // POST /auth/activate – activate the software with a license key (one-time)
  fastify.post('/activate', async (request: FastifyRequest, reply) => {
    await iniDatabase();
    const body = request.body as any;
    const licenseKey = body?.licenseKey;
    if (!licenseKey || typeof licenseKey !== 'string') {
      return reply.code(400).send({
        code: 400,
        message: 'Missing or invalid licenseKey in request body',
      });
    }

    const result = await verifyLicense(licenseKey);
    if (result.valid) {
      // Store the license system-wide (not per-user)
      await insertAccessKey(SYSTEM_ACTIVATION_KEY, licenseKey);

      const licenseData = result.data || {};
      const user = licenseData.user || 'unknown';
      const version = licenseData.features?.includes('pro') ? 'pro' : 'basic';

      return reply.code(200).send({
        code: 0,
        data: {
          activated: true,
          licensedTo: user,
          version,
          expiry: licenseData.expiry,
        },
        message: 'Activation successful',
      });
    }

    return reply.code(401).send({
      code: 401,
      message: result.reason || result.error,
    });
  });

  fastify.get('/activate', async () => ({ code: 0, data: '', message: '' }));

  // POST /auth/login – future user login (placeholder for now)
  fastify.post('/login', async (request: FastifyRequest, reply) => {
    return reply.code(501).send({
      code: 501,
      message: 'User login not yet implemented. Activate the software first via /auth/activate.',
    });
  });

  fastify.get('/login', async () => ({
    code: 0,
    data: { message: 'User login not yet implemented' },
    message: '',
  }));

  // GET /auth/status – check if software is activated
  fastify.get('/status', async (request, reply) => {
    await iniDatabase();
    const { getAccessKey } = await import('../service/access');
    const token = await getAccessKey(SYSTEM_ACTIVATION_KEY);
    if (!token) {
      return reply.code(401).send({
        code: 401,
        data: { activated: false },
        message: 'Not activated',
      });
    }

    const result = await verifyLicense(token);
    if (result.valid) {
      const licenseData = result.data || {};
      return {
        code: 0,
        data: {
          activated: true,
          licensedTo: licenseData.user || 'unknown',
          version: licenseData.features?.includes('pro') ? 'pro' : 'basic',
          expiry: licenseData.expiry,
        },
        message: '',
      };
    }

    return reply.code(401).send({
      code: 401,
      data: { activated: false },
      message: result.reason || 'License invalid or expired',
    });
  });
}