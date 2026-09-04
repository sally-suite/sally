import { FastifyInstance } from 'fastify';
import { Op } from 'sequelize';
import ToolConfig from '../models/tool_configs';
import { TOOL_CATALOG } from '../constants/tool-catalog';

/**
 * Read-only tool endpoints for the chat client. When creating an agent the
 * client fetches the list of ENABLED tool names for a doc type here. Requires
 * a normal authenticated user (uses the shared JWT).
 */
export async function toolRoutes(fastify: FastifyInstance) {
  // POST /api/tools/get_tools - enabled tool names for one or more types.
  //   body: { type?: string }  — omit/empty returns the union of all types.
  fastify.post('/get_tools', async (request) => {
    const body = (request.body as any) || {};
    const type = (body.type || '').toString().trim();

    try {
      const where: any = { enabled: true };
      if (type) {
        // Include the requested type plus cross-type 'common' tools.
        where.type = type === 'common' ? 'common' : { [Op.in]: [type, 'common'] };
      }
      const rows = await ToolConfig.findAll({
        where,
        order: [['type', 'ASC'], ['sortOrder', 'ASC'], ['name', 'ASC']],
      });
      const names = rows.map((r: any) => r.name).filter(Boolean);
      // Deduplicate while keeping order.
      return { code: 0, data: Array.from(new Set(names)), message: '' };
    } catch (err: any) {
      // Fail-open: return the full catalog so a DB hiccup never bricks the
      // client's agent-creation flow.
      console.error('Failed to load enabled tools:', err);
      const fallback = type
        ? [...(TOOL_CATALOG[type] || []), ...(TOOL_CATALOG.common || [])]
        : Object.values(TOOL_CATALOG).flat();
      return { code: 0, data: Array.from(new Set(fallback)), message: '' };
    }
  });

  fastify.get('/get_tools', async () => ({ code: 0, data: [], message: '' }));

  // POST /api/tools/get_tools_detail - enabled tools with metadata (for pickers)
  fastify.post('/get_tools_detail', async (request) => {
    const body = (request.body as any) || {};
    const type = (body.type || '').toString().trim();
    try {
      const where: any = { enabled: true };
      if (type) where.type = type === 'common' ? 'common' : { [Op.in]: [type, 'common'] };
      const rows = await ToolConfig.findAll({
        where,
        order: [['type', 'ASC'], ['sortOrder', 'ASC'], ['name', 'ASC']],
        attributes: ['id', 'name', 'type', 'displayName', 'description'],
      });
      return { code: 0, data: rows, message: '' };
    } catch (err: any) {
      console.error('Failed to load tool details:', err);
      return { code: 0, data: [], message: '' };
    }
  });

  fastify.get('/get_tools_detail', async () => ({ code: 0, data: [], message: '' }));
}