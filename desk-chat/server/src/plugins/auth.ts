import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import fp from 'fastify-plugin';

/**
 * Simple auth plugin that extracts user info from headers.
 * This mirrors the Next.js pattern of reading email/version from request headers.
 * No JWT is needed for local desktop usage.
 */
export async function authPlugin(fastify: FastifyInstance) {
  fastify.decorateRequest('userEmail', '');
  fastify.decorateRequest('userVersion', '');

  fastify.addHook('onRequest', async (request: FastifyRequest) => {
    const email = request.headers['email'] || request.headers['user-email'] || '';
    const version = request.headers['version'] || '';
    (request as any).userEmail = typeof email === 'string' ? email : email[0] || '';
    (request as any).userVersion = typeof version === 'string' ? version : version[0] || '';
  });
}

// Helper to get user email from request
export function getUserEmail(request: FastifyRequest): string {
  return (request as any).userEmail || '';
}

// Helper to get user version from request
export function getUserVersion(request: FastifyRequest): string {
  return (request as any).userVersion || '';
}

// @ts-ignore - fastify module augmentation
declare module 'fastify' {
  interface FastifyRequest {
    userEmail: string;
    userVersion: string;
  }
}
