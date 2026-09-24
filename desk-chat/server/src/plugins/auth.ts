import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import fp from 'fastify-plugin';

/**
 * User info extracted from the system license (set on each request).
 */
export interface UserInfo {
  email: string;
  version: string;
  licensedTo?: string;
  expiry?: string;
  [key: string]: unknown;
}

// Augment FastifyRequest with user-related properties
declare module 'fastify' {
  interface FastifyRequest {
    user: UserInfo;
    userEmail: string;
    userVersion: string;
  }
}

// Key used to store the system-wide activation in the access_key table
export const SYSTEM_ACTIVATION_KEY = '__system_activation__';

// Cache the license verification to avoid RSA crypto on every request.
// Re-verify once per minute.
let cachedUserData: { userData: UserInfo; expiresAt: number } | null = null;

async function resolveUserFromLicense(): Promise<UserInfo | null> {
  const now = Date.now();
  if (cachedUserData && now < cachedUserData.expiresAt) {
    return cachedUserData.userData;
  }

  // First try online token
  const { hasToken, getCachedUserState, isUserStateExpired, clearToken } = await import('../service/online-auth');
  const online = await hasToken();
  if (online) {
    const userState = await getCachedUserState();
    // Expired online license → don't trust the cached state; clear credentials
    // so the user is forced to re-activate.
    if (isUserStateExpired(userState)) {
      clearToken().catch(() => { /* ignore */ });
      return null;
    }
    if (userState && userState.email) {
      const email = userState.email;
      const version = userState.version || 'basic';
      const userData: UserInfo = { email, version, expiry: userState.exp };
      cachedUserData = { userData, expiresAt: now + 60_000 };
      return userData;
    }
  }

  // Fallback to offline RSA verification
  const { getAccessKey } = await import('../service/access');
  const { verifyLicense, getLicenseVersion } = await import('../utils/license');
  const token = await getAccessKey(SYSTEM_ACTIVATION_KEY);
  if (!token) return null;

  const result = await verifyLicense(token);
  if (!result.valid) return null;

  const licenseData = result.data || {};
  const email =  licenseData.user;
  const version = getLicenseVersion(licenseData);

  const userData: UserInfo = { email, version, expiry: licenseData.expiry };
  cachedUserData = { userData, expiresAt: now + 60_000 }; // cache 60 seconds
  return userData;
}

// Clear cache so next request re-verifies (call after activation / deactivation)
export function invalidateActivationCache() {
  cachedUserData = null;
}

async function authPlugin(fastify: FastifyInstance) {
  // Decorate request with legacy properties
  fastify.decorateRequest('userEmail', '');
  fastify.decorateRequest('userVersion', '');

  // Global hook: check system activation on every request (cached)
  fastify.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    const url = request.url;

    // Only check activation for API routes (/api/*)
    // Skip auth routes, static assets, health check, and the SPA homepage
    if (!url.startsWith('/api/') || url.startsWith('/api/auth/')) {
      return;
    }

    const userData = await resolveUserFromLicense();
    if (!userData) {
      return reply.code(401).send({
        code: 401,
        message: 'Software not activated. Call /auth/activate or /auth/login first.',
      });
    }

    // Set both the new `request.user` and legacy `request.userEmail` / `request.userVersion`
    request.user = userData;
    request.userEmail = userData.email;
    request.userVersion = userData.version;
  });
}

/** Get user email from request */
export function getUserEmail(request: FastifyRequest): string {
  return request.user?.email || '';
}

/** Get full user info */
export function getUser(request: FastifyRequest): UserInfo {
  return request.user || { email: '', version: '' };
}

// Wrap with fastify-plugin to break encapsulation
export default fp(authPlugin, { name: 'auth' });