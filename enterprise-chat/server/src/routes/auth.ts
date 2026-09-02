import { FastifyInstance, FastifyRequest } from 'fastify';
import { AUTH_COOKIE_NAME } from '../plugins/auth';
import {
  findUserByEmail,
  verifyPassword,
  createUserWithPassword,
} from '../service/local-auth';
import { ENABLE_REGIST } from '../constants/site';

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

    const token = reply.signToken({
      email: user.email,
      userId: user.id,
      version: 'basic',
      isAdmin: !!user.isAdmin,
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
}

