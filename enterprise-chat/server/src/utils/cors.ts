import { FastifyRequest } from 'fastify';

/**
 * Build CORS headers for streaming/SSE responses that write headers via
 * `reply.raw.writeHead()` + `reply.hijack()`.
 *
 * Those responses bypass Fastify's normal reply pipeline (onSend), so the
 * `@fastify/cors` plugin never gets a chance to attach the headers. To keep
 * behaviour consistent with the global config (`origin: true`, which reflects
 * the request's Origin header), we reconstruct the same headers here.
 */
export function buildCorsHeaders(request: FastifyRequest): Record<string, string> {
  const origin = request.headers.origin;

  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':
      'Content-Type, Authorization, request-id, email, version, user-email',
  };

  if (origin) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Vary'] = 'Origin';
  }

  return headers;
}
