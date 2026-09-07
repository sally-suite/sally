import { FastifyInstance, FastifyRequest } from 'fastify';
import crypto from 'crypto';
import { AUTH_COOKIE_NAME } from '../plugins/auth';
import {
  findUserByEmail,
  verifyPassword,
  createUserWithPassword,
} from '../service/local-auth';
import { ENABLE_REGIST, ENABLE_PLUGIN_SSO, PLUGIN_SSO_SECRET } from '../constants/site';

// Register routes are exposed at BOTH /auth/* (SPA-facing, public) and
// /api/auth/* (public). See app.ts and routes/index.ts.

async function setAuthCookie(reply: any, token: string) {
  reply.setCookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30, // 30 days
  });
}

export async function authRoutes(fastify: FastifyInstance) {
  // POST /auth/login – local email + password login, returns a JWT.
  fastify.post('/login', async (request: FastifyRequest, reply) => {
    const body = request.body as any;
    const email = (body?.email || '').toLowerCase().trim();
    const password = body?.password;

    if (!email || !password) {
      return reply.code(400).send({
        code: 400,
        message: 'Missing email or password',
      });
    }

    const user = await findUserByEmail(email);
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return reply.code(401).send({
        code: 401,
        message: 'Invalid email or password',
      });
    }

    // Admin-only backend: non-admin accounts cannot log in to the admin SPA.
    if (!user.isAdmin) {
      return reply.code(403).send({
        code: 403,
        message: '非管理员账号无法登录管理后台',
      });
    }

    const token = reply.signToken({
      email: user.email,
      userId: user.id,
      version: 'basic',
      isAdmin: true,
    });
    await setAuthCookie(reply, token);

    return {
      code: 0,
      data: token,
      message: 'Login successful',
    };
  });

  fastify.get('/login', async () => ({
    code: 0,
    data: { message: 'User login' },
    message: '',
  }));

  // POST /auth/register – optional self-registration for intranet users.
  fastify.post('/register', async (request: FastifyRequest, reply) => {
    if (!ENABLE_REGIST) {
      return reply.code(403).send({ code: 403, message: 'Registration is disabled' });
    }

    const body = request.body as any;
    const email = (body?.email || '').toLowerCase().trim();
    const password = body?.password;
    const name = body?.name;

    if (!email || !password) {
      return reply.code(400).send({ code: 400, message: 'Missing email or password' });
    }
    if (typeof password !== 'string' || password.length < 6) {
      return reply.code(400).send({ code: 400, message: 'Password must be at least 6 characters' });
    }

    const existing = await findUserByEmail(email);
    if (existing) {
      return reply.code(409).send({ code: 409, message: 'Email already registered' });
    }

    const user = await createUserWithPassword(email, password, { name });
    return {
      code: 0,
      data: { email: user.email, name: user.name },
      message: 'Registration successful',
    };
  });

  fastify.get('/register', async () => ({
    code: 0,
    data: { message: 'User register', enabled: ENABLE_REGIST },
    message: '',
  }));

  // GET /auth/status – report current authenticated user (compat with sally-chat SPA).
  fastify.get('/status', async (request: FastifyRequest, reply) => {
    let token = '';
    const authorization = request.headers.authorization;
    if (authorization && authorization.startsWith('Bearer ')) {
      token = authorization.slice(7).trim();
    }
    if (!token) {
      token = (request.cookies as any)?.[AUTH_COOKIE_NAME] || '';
    }

    if (!token) {
      return reply.code(401).send({
        code: 401,
        data: { activated: false },
        message: 'Not logged in',
      });
    }

    try {
      const decoded = await request.jwtVerify<{ email?: string; version?: string; isAdmin?: boolean }>();
      return {
        code: 0,
        data: {
          activated: true,
          licensedTo: decoded.email || 'unknown',
          email: decoded.email,
          version: decoded.version || 'basic',
          isAdmin: !!decoded.isAdmin,
          type: 'local',
        },
        message: '',
      };
    } catch {
      return reply.code(401).send({
        code: 401,
        data: { activated: false },
        message: 'Invalid or expired token',
      });
    }
  });

  // POST /auth/logout – clear the auth cookie.
  fastify.post('/logout', async (request, reply) => {
    reply.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
    return { code: 0, data: null, message: 'Logged out' };
  });

  // POST /auth/activate – compatibility stub. In the self-hosted build,
  // users log in directly; this returns the same 401 to signal activation is not used.
  fastify.post('/activate', async (request, reply) => {
    return reply.code(200).send({
      code: 0,
      data: { activated: true, type: 'local', message: 'Self-hosted build: no activation required' },
      message: '',
    });
  });

  fastify.get('/activate', async () => ({ code: 0, data: '', message: '' }));

  // POST /auth/plugin-sso – OnlyOffice plugin auto-register/login.
  //
  // The plugin passes the host-editor-provided user info (id = email, name)
  // together with an HMAC-SHA256 signature computed with PLUGIN_SSO_SECRET
  // (the same secret is embedded into the plugin package at download time by
  // onlyoffice-addin.ts). Accounts created here get a random password the
  // end user never knows, so they cannot be used for password login elsewhere.
  // Idempotent: existing users are logged in, not modified.
  fastify.post('/plugin-sso', async (request: FastifyRequest, reply) => {
    if (!ENABLE_PLUGIN_SSO) {
      return reply.code(403).send({ code: 403, message: 'Plugin SSO is disabled' });
    }

    const body = request.body as any;
    const email = (body?.email || '').toLowerCase().trim();
    const name = body?.name;
    const timestamp = Number(body?.timestamp);
    const sign = String(body?.sign || '');

    if (!email) {
      return reply.code(400).send({ code: 400, message: 'Missing email' });
    }
    if (!Number.isFinite(timestamp) || Math.abs(Date.now() - timestamp) > 5 * 60 * 1000) {
      return reply.code(401).send({ code: 401, message: 'Invalid or expired request' });
    }
    const expected = crypto
      .createHmac('sha256', PLUGIN_SSO_SECRET)
      .update(`${email}|${timestamp}`)
      .digest('hex');
    const a = new Uint8Array(Buffer.from(expected, 'hex'));
    const b = new Uint8Array(Buffer.from(sign, 'hex'));
    if (a.length !== b.length || !crypto.timingSafeEqual(a as any, b as any)) {
      return reply.code(401).send({ code: 401, message: 'Invalid signature' });
    }

    let user = await findUserByEmail(email);
    if (!user) {
      // Random password: the end user never knows it, so this account cannot
      // be used for password login anywhere — it exists only for plugin SSO.
      const randomPassword = crypto.randomBytes(24).toString('hex');
      user = await createUserWithPassword(email, randomPassword, { name });
    }

    const token = reply.signToken({
      email: user.email,
      userId: user.id,
      version: 'basic',
      isAdmin: !!user.isAdmin,
    });
    await setAuthCookie(reply, token);

    return {
      code: 0,
      data: { token, email: user.email, name: user.name },
      message: 'Plugin SSO login successful',
    };
  });
}

