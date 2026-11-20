import { FastifyInstance, FastifyRequest } from 'fastify';
import {
    listSourcesWithValidity,
    removeSource,
    resolveSource,
    connectEnterpriseSource,
    SALLY_SOURCE_ID,
    LOCAL_SOURCE_ID,
} from '../service/sources';
import { clearToken } from '../service/online-auth';
import { invalidateEnterpriseAuthCache } from '../plugins/auth';

/**
 * Model-source management API. Registered both at /sources (top level,
 * reachable before activation — connecting the first enterprise server is
 * itself an activation path) and /api/sources via routes/index.ts.
 * @module routes/sources
 */
export async function sourcesRoutes(fastify: FastifyInstance) {
  // GET /sources – all sources with validity, no credentials included
  fastify.get('/', async () => {
    const sources = await listSourcesWithValidity();
    return { code: 0, data: { sources }, message: '' };
  });

  // POST /sources/login – { url, email, password, label? } → upsert one source
  fastify.post('/login', async (request: FastifyRequest, reply) => {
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
        source: {
          id: source.id,
          kind: source.kind,
          label: source.label,
          baseUrl: source.baseUrl,
          email: source.email,
          status: source.status,
        },
        token,
      },
      message: 'Enterprise login successful',
    };
  });

  // POST /sources/logout – { id } → drop that source ('sally' clears Sally activation)
  fastify.post('/logout', async (request: FastifyRequest, reply) => {
    const body = request.body as any;
    const id = body?.id || '';
    if (!id) {
      return reply.code(400).send({ code: 400, message: 'Missing source id' });
    }
    if (id === 'local') {
      return reply.code(400).send({ code: 400, message: 'The local source cannot be removed' });
    }
    if (id === SALLY_SOURCE_ID) {
      await clearToken();
    } else {
      await removeSource(id);
    }
    invalidateEnterpriseAuthCache();
    return { code: 0, data: { loggedOut: true, id }, message: '' };
  });

  // GET /sources/:id/token – on-demand credential for direct data-plane calls
  // (files / sessions / projects on that enterprise server). Tokens stay
  // server-side at rest; the frontend holds them in memory only.
  fastify.get('/:id/token', async (request: FastifyRequest, reply) => {
    const { id } = request.params as { id: string };
    if (!id || id === LOCAL_SOURCE_ID || id === SALLY_SOURCE_ID) {
      return reply.code(400).send({ code: 400, message: 'Invalid source id' });
    }
    const source = await resolveSource(id);
    if (!source || source.kind !== 'enterprise' || !source.credential) {
      return reply.code(404).send({ code: 404, message: 'Source not found or has no credential' });
    }
    return { code: 0, data: { token: source.credential }, message: '' };
  });
}
