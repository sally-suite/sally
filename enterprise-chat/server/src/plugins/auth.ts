import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import fp from 'fastify-plugin';
import jwt from '@fastify/jwt';
import cookie from '@fastify/cookie';
import { JWT_SECRET } from '../constants/site';

/**
 * User info resolved from the JWT (set on each authenticated request).
 */
export interface UserInfo {
  email: string;
  version: string;
  isAdmin?: boolean;
  licensedTo?: string;
  [key: string]: unknown;
}

// Augment FastifyRequest with user-related properties.
// Note: `request.user` itself is owned by @fastify/jwt (typed string | object | Buffer),
// so we keep our typed payload on separate properties and access it via casts in the helpers.
declare module 'fastify' {
  interface FastifyRequest {
    userEmail: string;
    userId: string;
    userVersion: string;
    isAdmin: boolean;
  }
}

export const SYSTEM_ACTIVATION_KEY = '__system_activation__';

// Cookie name used to carry the JWT (in addition to the Authorization header)
export const AUTH_COOKIE_NAME = 'enterprise-auth';

// API prefixes that do NOT require authentication.
const PUBLIC_API_PREFIXES = [
  '/api/auth/',
  '/api/version',
  '/api/server-config',
  // Public, read-only site config (site_name/logo/dark mode/languages/registration).
  '/api/site/',
  // OnlyOffice Document Server fetches files and posts callbacks without user JWT.
  '/api/onlyoffice/file/',
  '/api/onlyoffice/callback',
  // Office add-in manifest is fetched by install scripts / Office itself without a JWT.
  '/api/manifest/',
  // Generated one-liner install scripts (curl | sudo bash / irm | iex) have no JWT.
  '/api/office-addin/install-script',
  // Relay 目录打包预览（docs 8.3 / 14.2 A#7）：子资源由浏览器发起，凭证只能落在
  // URL 路径里（?token= 不参与相对解析），故此处放行、由路由自行校验路径中的 JWT。
  '/api/relay/bp/',
];

async function authPlugin(fastify: FastifyInstance) {
  // Enable cookie parsing (used to carry the JWT alongside the Authorization header)
  await fastify.register(cookie);

  // Register JWT with a configurable secret (JWT_SECRET env, required in prod)
  await fastify.register(jwt, {
    secret: JWT_SECRET,
    sign: { expiresIn: process.env.JWT_EXPIRES_IN || '30d' },
    cookie: {
      cookieName: AUTH_COOKIE_NAME,
      signed: false,
    },
  });

  // Decorate request with legacy properties
  fastify.decorateRequest('userEmail', '');
  fastify.decorateRequest('userId', '');
  fastify.decorateRequest('userVersion', '');
  fastify.decorateRequest('isAdmin', false);

  // Global hook: verify JWT for protected API routes.
  fastify.addHook('preHandler', async (request: FastifyRequest, reply: FastifyReply) => {
    const url = request.url;

    // Only enforce auth for /api/* routes.
    if (!url.startsWith('/api/')) {
      return;
    }
    // Skip explicitly public API endpoints.
    if (PUBLIC_API_PREFIXES.some((p) => url.startsWith(p))) {
      return;
    }

    let token = '';
    const authorization = request.headers.authorization;
    if (authorization && authorization.startsWith('Bearer ')) {
      token = authorization.slice(7).trim();
    }
    // An explicit ?token= (EventSource/SSE, iframe documents) is attached by the
    // client to *this* request, so it outranks the browser-wide cookie: several tabs
    // may be logged in as different users, and a cookie planted by one of them must
    // not silently switch the identity of another tab's stream.
    if (!token) {
      const queryToken = (request.query as any)?.token;
      if (typeof queryToken === 'string' && queryToken) {
        token = queryToken;
      }
    }
    // Fallback: read the JWT from cookie (iframe child assets cannot carry a token).
    if (!token) {
      token = (request.cookies as any)?.[AUTH_COOKIE_NAME] || '';
    }
    if (!token) {
      // Read-only agent display-name endpoint: anonymous callers (document
      // workspace share guests) are allowed through; the route itself then
      // returns only presentation fields (no prompts/instructions/tools).
      if (url.startsWith('/api/agent/builtin_configs')) {
        return;
      }
      return reply.code(401).send({
        code: 401,
        message: 'Unauthorized. Please log in first.',
      });
    }

    try {
      // Verify the resolved token explicitly: request.jwtVerify() without
      // arguments only extracts from the Authorization header / auth cookie,
      // which misses the query-string token used by EventSource (SSE).
      const decoded = fastify.jwt.verify(token) as {
        email?: string;
        userId?: string;
        version?: string;
        isAdmin?: boolean;
      };
      const email = decoded.email || '';
      const version = decoded.version || 'basic';
      const isAdmin = !!decoded.isAdmin;

      (request as any).user = { email, userId: decoded.userId, version, isAdmin };
      request.userEmail = email;
      request.userId = decoded.userId || '';
      request.userVersion = version;
      request.isAdmin = isAdmin;
    } catch (err) {
      // Same anonymous fallback for this endpoint when the token is invalid
      // or expired (e.g. stale guest session) — degrade to public fields
      // instead of failing the whole document workspace UI.
      if (url.startsWith('/api/agent/builtin_configs')) {
        return;
      }
      return reply.code(401).send({
        code: 401,
        message: 'Invalid or expired token.',
      });
    }
  });

  // Decorate reply with helpers for issuing JWTs.
  fastify.decorateReply('signToken', function (this: FastifyReply, payload: object) {
    return this.server.jwt.sign(payload);
  });
}

/** Get user email from request */
export function getUserEmail(request: FastifyRequest): string {
  const u = (request as any).user as UserInfo | undefined;
  return u?.email || '';
}

/** Get full user info */
export function getUser(request: FastifyRequest): UserInfo {
  const u = (request as any).user as UserInfo | undefined;
  return (u && u.email) ? u : { email: '', version: '' };
}

/** Whether the current request is made by an admin user. */
export function isAdminUser(request: FastifyRequest): boolean {
  const u = (request as any).user as UserInfo | undefined;
  return !!u?.isAdmin;
}

/** Shorthand to require admin privileges. Returns true if allowed. */
export function requireAdmin(request: FastifyRequest, reply: FastifyReply): boolean {
  if (!isAdminUser(request)) {
    reply.code(403).send({ code: 403, message: 'Forbidden. Admin access required.' });
    return false;
  }
  return true;
}

// Wrap with fastify-plugin to break encapsulation
export default fp(authPlugin, { name: 'auth' });

// Re-export helper to attach to the Fastify namespace.
declare module 'fastify' {
  interface FastifyReply {
    signToken(payload: object): string;
  }
}
