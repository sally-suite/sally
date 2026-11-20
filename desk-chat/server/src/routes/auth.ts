import { FastifyInstance, FastifyRequest } from 'fastify';
import { insertAccessKey, deleteAccessKey } from '../service/access';
import { iniDatabase } from '../service/database';
import { verifyLicense, getLicenseVersion } from '../utils/license';
import { saveToken, hasToken, proxyToSally, clearToken, isUserStateExpired } from '../service/online-auth';
import {
  clearEnterpriseSession,
  getEnterpriseSession,
  saveEnterpriseSession,
  verifyEnterpriseSession,
} from '../service/enterprise-auth';
import { invalidateEnterpriseAuthCache, invalidateActivationCache } from '../plugins/auth';
import { invalidateUserLicenseCache } from './user';

// System-wide activation — stored under a fixed key, not per-user
const SYSTEM_ACTIVATION_KEY = '__system_activation__';

// Sally activation (online token / offline license) and the enterprise
// session are mutually exclusive: while an enterprise session is active,
// any Sally activation is dropped so identity resolution falls back to
// the enterprise session.
async function clearSallyActivation() {
  const online = await hasToken();
  if (online) {
    await clearToken();
  }
  await deleteAccessKey(SYSTEM_ACTIVATION_KEY);
  invalidateActivationCache();
  invalidateUserLicenseCache();
}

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

  // POST /auth/enterprise/login – { url, email, password }
  fastify.post('/enterprise/login', async (request: FastifyRequest, reply) => {
    const body = request.body as any;
    const url = (body?.url || '').trim().replace(/\/+$/, '');
    const email = (body?.email || '').toLowerCase().trim();
    const password = body?.password;

    if (!url || !/^https?:\/\//i.test(url) || !email || !password) {
      return reply.code(400).send({
        code: 400,
        message: 'Missing or invalid url / email / password',
      });
    }

    try {
      const resp = await fetch(`${url}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
        signal: AbortSignal.timeout(20000),
      });
      const result: any = await resp.json().catch(() => null);
      const token = result?.code === 0
        ? (typeof result.data === 'string' ? result.data : result.data?.token)
        : undefined;
      if (!token) {
        return reply.code(401).send({
          code: 401,
          message: result?.message || 'Enterprise login failed',
        });
      }

      await saveEnterpriseSession({ url, token, email, savedAt: Date.now() });
      await clearSallyActivation();
      invalidateEnterpriseAuthCache();
      return {
        code: 0,
        data: { token, url, email },
        message: 'Enterprise login successful',
      };
    } catch (e: any) {
      return reply.code(502).send({
        code: 502,
        message: `Failed to connect to enterprise server: ${e.message}`,
      });
    }
  });

  fastify.get('/enterprise/login', async () => ({
    code: 0,
    data: { message: 'Enterprise login' },
    message: '',
  }));

  // GET /auth/enterprise/state – current enterprise session (if any)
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
      // Token rejected by the enterprise server → session is dead, clear it.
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
    return {
      code: 0,
      data: { authenticated: true, url: session.url, email: session.email, token: session.token },
      message: '',
    };
  });

  // POST /auth/enterprise/logout – drop the server-side enterprise session
  fastify.post('/enterprise/logout', async () => {
    await clearEnterpriseSession();
    invalidateEnterpriseAuthCache();
    return { code: 0, data: { loggedOut: true }, message: '' };
  });

  fastify.get('/enterprise/logout', async () => {
    await clearEnterpriseSession();
    invalidateEnterpriseAuthCache();
    return { code: 0, data: { loggedOut: true }, message: '' };
  });
}
