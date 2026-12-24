import { FastifyRequest, FastifyReply, FastifyInstance } from 'fastify';
import { AUTH_COOKIE_NAME } from '../plugins/auth';

/**
 * JWT auth for non-/api routes (e.g. /workspace/*).
 * Accepts Bearer header, enterprise-auth cookie, or ?token= (SSE / iframe).
 */
export async function authenticateRequest(
  request: FastifyRequest,
  reply: FastifyReply,
  fastify: FastifyInstance,
): Promise<boolean> {
  let token = '';
  const authorization = request.headers.authorization;
  if (authorization && authorization.startsWith('Bearer ')) {
    token = authorization.slice(7).trim();
  }
  // Explicit ?token= outranks the browser-wide cookie (see plugins/auth.ts):
  // different tabs may be logged in as different users.
  if (!token) {
    const queryToken = (request.query as { token?: string })?.token;
    if (typeof queryToken === 'string' && queryToken) {
      token = queryToken;
    }
  }
  if (!token) {
    token = (request.cookies as Record<string, string> | undefined)?.[AUTH_COOKIE_NAME] || '';
  }
  if (!token) {
    await reply.code(401).send({ error: 'Unauthorized' });
    return false;
  }

  try {
    const decoded = fastify.jwt.verify(token) as {
      email?: string;
      userId?: string;
      version?: string;
      isAdmin?: boolean;
    };
    const email = decoded.email || '';
    request.userEmail = email;
    request.userId = decoded.userId || '';
    request.userVersion = decoded.version || 'basic';
    request.isAdmin = !!decoded.isAdmin;
    (request as any).user = { email, userId: decoded.userId, version: decoded.version, isAdmin: decoded.isAdmin };
    return true;
  } catch {
    await reply.code(401).send({ error: 'Invalid or expired token' });
    return false;
  }
}
