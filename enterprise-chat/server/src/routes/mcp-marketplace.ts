import { FastifyInstance } from 'fastify';
import fs from 'fs';
import {
  getConnectorDetail,
  isMarketplaceAvailable,
  listConnectors,
} from '../service/mcp-connectors/catalog';
import {
  disableMarketplaceConnector,
  enableMarketplaceConnector,
  getConnectorIconPath,
  saveMarketplaceCredentials,
} from '../service/mcp-connectors/runtime';

export async function mcpMarketplaceRoutes(fastify: FastifyInstance) {
  fastify.get('/status', async () => ({
    available: await isMarketplaceAvailable(),
  }));

  fastify.get('/connectors', async (request) => {
    const email = request.userEmail as string | undefined;
    const query = request.query as Record<string, string | undefined>;
    const q = query.q || '';
    const offset = Math.max(0, parseInt(query.offset || '0', 10) || 0);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit || '40', 10) || 40));
    const locale = query.locale;
    if (!(await isMarketplaceAvailable())) {
      return { total: 0, offset, limit, items: [], available: false };
    }
    const result = await listConnectors({ q, offset, limit, locale, userEmail: email });
    return { ...result, available: true };
  });

  fastify.get('/connectors/:id', async (request, reply) => {
    const email = request.userEmail as string | undefined;
    const { id } = request.params as { id: string };
    const locale = (request.query as { locale?: string }).locale;
    const detail = await getConnectorDetail(id, locale, email);
    if (!detail) {
      return reply.code(404).send({ error: 'Connector not found' });
    }
    return detail;
  });

  fastify.get('/connectors/:id/icon', async (request, reply) => {
    const { id } = request.params as { id: string };
    const iconPath = await getConnectorIconPath(id);
    if (!iconPath) {
      return reply.code(404).send({ error: 'Icon not found' });
    }
    const stream = fs.createReadStream(iconPath);
    const ext = iconPath.toLowerCase().endsWith('.svg') ? 'image/svg+xml' : 'image/png';
    return reply.type(ext).send(stream);
  });

  fastify.post('/connectors/:id/enable', async (request, reply) => {
    const email = request.userEmail as string | undefined;
    if (!email) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }
    const { id } = request.params as { id: string };
    try {
      await enableMarketplaceConnector(id, email);
      const detail = await getConnectorDetail(id, undefined, email);
      return { ok: true, connector: detail };
    } catch (err: any) {
      return reply.code(400).send({ error: err.message || 'Enable failed' });
    }
  });

  fastify.post('/connectors/:id/disable', async (request, reply) => {
    const email = request.userEmail as string | undefined;
    if (!email) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }
    const { id } = request.params as { id: string };
    try {
      await disableMarketplaceConnector(id, email);
      return { ok: true };
    } catch (err: any) {
      return reply.code(400).send({ error: err.message || 'Disable failed' });
    }
  });

  fastify.put('/connectors/:id/credentials', async (request, reply) => {
    const email = request.userEmail as string | undefined;
    if (!email) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }
    const { id } = request.params as { id: string };
    const body = (request.body || {}) as { secrets?: Record<string, string> };
    if (!body.secrets || typeof body.secrets !== 'object') {
      return reply.code(400).send({ error: 'Missing secrets object' });
    }
    try {
      await saveMarketplaceCredentials(id, body.secrets, email);
      const detail = await getConnectorDetail(id, undefined, email);
      return { ok: true, authStatus: detail?.authStatus };
    } catch (err: any) {
      return reply.code(400).send({ error: err.message || 'Save credentials failed' });
    }
  });
}