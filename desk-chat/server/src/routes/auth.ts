import { FastifyInstance, FastifyRequest } from 'fastify';
import { insertAccessKey } from '../service/access';
import { iniDatabase } from '../service/database';
import { verifyLicense, getLicenseVersion } from '../utils/license';
import { saveToken, hasToken, proxyToSally, clearToken, isUserStateExpired } from '../service/online-auth';
import {
  clearEnterpriseSession,
  getEnterpriseSession,
  verifyEnterpriseSession,
} from '../service/enterprise-auth';
import {
  connectEnterpriseSource,
  listSources,
  removeSource,
  clearSallyActivation,
} from '../service/sources';
import { invalidateEnterpriseAuthCache, SYSTEM_ACTIVATION_KEY } from '../plugins/auth';

export async function authRoutes(fastify: FastifyInstance) {
  // POST /auth/activate – offline activation with RSA license key (one-time)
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
      // Clear any previous online activation data
      await clearToken();

      // Store the license system-wide (not per-user)
      await insertAccessKey(SYSTEM_ACTIVATION_KEY, licenseKey);

      const licenseData = result.data || {};
      const user = licenseData.user || 'unknown';
      const version = getLicenseVersion(licenseData);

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

  // POST /auth/login – online activation via sally.bot
  // Proxies to https://www.sally.bot/auth/login, saves the returned token
  fastify.post('/login', async (request: FastifyRequest, reply) => {
    const body = request.body as any;
    const licenseKey = body?.licenseKey;
    if (!licenseKey || typeof licenseKey !== 'string') {
      return reply.code(400).send({
        code: 400,
        message: 'Missing or invalid licenseKey in request body',
      });
    }

    try {
      // Proxy to online sally.bot — result.data is the token string
      const result = await proxyToSally('/auth/login', {
        body: { licenseKey },
      });
      if (result.code === 0 && result.data) {
        const tokenStr = result.data;
        // Save the token to ~/.Sally/token
        await saveToken(tokenStr);
        // After saving the token, call check_state to cache user info
        try {
          const stateResult = await proxyToSally('/api/user/check_state');
          if (stateResult.code === 0 && stateResult.data) {
            const { saveUserState } = await import('../service/online-auth');
            await saveUserState({
              ...stateResult.data,
              key: tokenStr,
            });
          }
        } catch (e) {
          console.log('Failed to fetch user state after login, token saved but state not cached');
        }
        return { code: 0, data: tokenStr, message: 'Online activation successful' };
      }

      return reply.code(401).send({
        code: 401,
        message: result.message || 'Online activation failed',
      });
    } catch (e: any) {
      return reply.code(502).send({
        code: 502,
        message: `Failed to connect to activation server: ${e.message}`,
      });
    }
  });

  fastify.get('/login', async () => ({
    code: 0,
    data: { message: 'User login' },
    message: '',
  }));

  // GET /auth/status – check if software is activated (offline or online)
  fastify.get('/status', async (request, reply) => {
    // First check online token
    const onlineToken = await hasToken();
    if (onlineToken) {
      try {
        const result = await proxyToSally('/api/user/check_state');
        if (result.code === 0 && result.data && !isUserStateExpired(result.data)) {
          return {
            code: 0,
            data: {
              activated: true,
              licensedTo: result.data.email || 'unknown',
              version: result.data.version || 'basic',
              expiry: result.data.exp,
              type: 'online',
            },
            message: '',
          };
        }
        // Rejected or expired online license → clear local credentials and
        // fall through (status will report not activated).
        await clearToken();
      } catch {
        // Fall through to offline check if online fails
      }
    }

    // Fallback to offline RSA verification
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
          version: getLicenseVersion(licenseData),
          expiry: licenseData.expiry,
          type: 'offline',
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

  // ---------------------------------------------------------------------
  // Enterprise desktop mode: the local server owns the enterprise session,
  // mirroring the Sally online-activation flow. Login proxies to the
  // enterprise server, stores the session server-side and returns the JWT
  // (the frontend only keeps it as a cache for direct remote-scope calls).
  // ---------------------------------------------------------------------

  // POST /auth/enterprise/login – { url, email, password } → upsert one source
  fastify.post('/enterprise/login', async (request: FastifyRequest, reply) => {
    const body = request.body as any;
    const result = await connectEnterpriseSource({
      url: body?.url,
      email: body?.email,
      password: body?.password,
      label: body?.label,
    });
    if (!result.ok) {
      return reply.code(result.code).send({ code: result.code, message: result.message });
    }
    const { source, token } = result;
    return {
      code: 0,
      data: {
        token,
        url: source.baseUrl,
        email: source.email,
        sourceId: source.id,
        sourceLabel: source.label,
      },
      message: 'Enterprise login successful',
    };
  });

  fastify.get('/enterprise/login', async () => ({
    code: 0,
    data: { message: 'Enterprise login' },
    message: '',
  }));

  // GET /auth/enterprise/state – current default enterprise session + all sources
  fastify.get('/enterprise/state', async (request, reply) => {
    const session = await getEnterpriseSession();
    if (!session) {
      return reply.code(401).send({
        code: 401,
        data: { authenticated: false },
        message: 'No enterprise session',
      });
    }
    const verified = await verifyEnterpriseSession();
    if (!verified) {
      // Token rejected by the enterprise server → default source is dead, drop it.
      await clearEnterpriseSession();
      return reply.code(401).send({
        code: 401,
        data: { authenticated: false },
        message: 'Enterprise session expired',
      });
    }
    // Self-heal: drop Sally credentials that predate the mutual-exclusion
    // rule (e.g. activated Sally before connecting to the enterprise server).
    await clearSallyActivation();
    const sources = await listSources();
    return {
      code: 0,
      data: {
        authenticated: true,
        url: session.url,
        email: session.email,
        token: session.token,
        sources,
      },
      message: '',
    };
  });

  // POST /auth/enterprise/logout – drop the default source (or the given one)
  fastify.post('/enterprise/logout', async (request: FastifyRequest, reply) => {
    const id = (request.body as any)?.id;
    if (id) {
      await removeSource(id);
    } else {
      await clearEnterpriseSession();
    }
    invalidateEnterpriseAuthCache();
    return { code: 0, data: { loggedOut: true }, message: '' };
  });

  fastify.get('/enterprise/logout', async () => {
    await clearEnterpriseSession();
    invalidateEnterpriseAuthCache();
    return { code: 0, data: { loggedOut: true }, message: '' };
  });
}
