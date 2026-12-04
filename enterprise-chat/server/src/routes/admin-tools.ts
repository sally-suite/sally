import { FastifyInstance } from 'fastify';
import { Op } from 'sequelize';
import ToolConfig from '../models/tool_configs';
import { TOOL_CATALOG, TOOL_LABELS, TOOL_TYPES } from '../constants/tool-catalog';

/**
 * Admin tool-management routes. Registered inside the admin plugin so they
 * inherit the /api/admin/* isAdmin guard (see routes/admin.ts).
 *
 * The tool catalog (which tools exist per doc type) lives in
 * constants/tool-catalog.ts; the enabled/disabled state lives in the
 * `tool_configs` table. `catalog` seeds missing rows into the DB (findOrCreate,
 * so manually disabled tools are never re-enabled by a sync).
 */

/** Seed any catalog tools that do not yet have a DB row. */
async function syncCatalog(): Promise<void> {
  for (const type of Object.keys(TOOL_CATALOG)) {
    const names = TOOL_CATALOG[type] || [];
    for (let i = 0; i < names.length; i++) {
      const name = names[i];
      const [row, created] = await ToolConfig.findOrCreate({
        where: { type, name },
        defaults: {
          type,
          name,
          displayName: TOOL_LABELS[name] || name,
          description: '',
          enabled: true,
          sortOrder: i,
        },
      });
      // Backfill displayName for rows created before TOOL_LABELS existed.
      if (!created && !(row as any).displayName && TOOL_LABELS[name]) {
        await row.update({ displayName: TOOL_LABELS[name] });
      }
    }
  }
}

export async function registerAdminToolRoutes(fastify: FastifyInstance) {
  // POST /api/admin/tools/catalog - list per doc type, seeding the catalog first.
  // Returns { type, list } for the requested type (or every type when omitted).
  fastify.post('/tools/catalog', async (request) => {
    const body = (request.body as any) || {};
    const type = (body.type || '').toString().trim();

    await syncCatalog();

    const where: any = {};
    if (type) where.type = type;
    const rows = await ToolConfig.findAll({
      where,
      order: [['type', 'ASC'], ['sortOrder', 'ASC'], ['name', 'ASC']],
    });

    if (type) {
      return { code: 0, data: { type, list: rows }, message: '' };
    }
    const grouped: Record<string, any[]> = {};
    for (const t of Object.keys(TOOL_CATALOG)) grouped[t] = [];
    for (const row of rows) {
      (grouped[(row as any).type] = grouped[(row as any).type] || []).push(row);
    }
    return { code: 0, data: { types: TOOL_TYPES, grouped }, message: '' };
  });

  // POST /api/admin/tools/list - paginated/filterable list of tool rows
  fastify.post('/tools/list', async (request) => {
    const body = (request.body as any) || {};
    const keyword = (body.keyword || '').toString().trim();
    const type = (body.type || '').toString().trim();
    const enabled = body.enabled; // true | false | undefined
    const offset = Math.max(0, Number(body.offset) || 0);
    const limit = Math.min(Math.max(1, Number(body.limit) || 200), 500);

    const where: any = {};
    if (type) where.type = type;
    if (enabled === true || enabled === 'true') where.enabled = true;
    if (enabled === false || enabled === 'false') where.enabled = false;
    if (keyword) {
      where[Op.or] = [
        { name: { [Op.like]: '%' + keyword + '%' } },
        { displayName: { [Op.like]: '%' + keyword + '%' } },
        { description: { [Op.like]: '%' + keyword + '%' } },
      ];
    }

    const { rows, count } = await ToolConfig.findAndCountAll({
      where,
      order: [['type', 'ASC'], ['sortOrder', 'ASC'], ['name', 'ASC']],
      limit,
      offset,
    });

    return { code: 0, data: { list: rows, total: count }, message: '' };
  });

  // POST /api/admin/tools/save - update a tool row (displayName / description /
  // enabled / sortOrder)
  fastify.post('/tools/save', async (request) => {
    const body = (request.body as any) || {};
    const { id } = body;
    if (!id) {
      return { code: 1, data: null, message: 'id is required' };
    }
    const row = await ToolConfig.findByPk(Number(id));
    if (!row) {
      return { code: 1, data: null, message: 'Tool not found' };
    }

    const updates: any = {};
    if (body.displayName !== undefined) updates.displayName = String(body.displayName || '').trim();
    if (body.description !== undefined) updates.description = String(body.description || '').trim();
    if (typeof body.enabled === 'boolean') updates.enabled = body.enabled;
    else if (body.enabled === 'true') updates.enabled = true;
    else if (body.enabled === 'false') updates.enabled = false;
    if (body.sortOrder !== undefined) updates.sortOrder = Number(body.sortOrder) || 0;

    await row.update(updates);
    return { code: 0, data: row, message: 'Saved' };
  });

  // POST /api/admin/tools/toggle - quick enable/disable by id
  fastify.post('/tools/toggle', async (request) => {
    const body = (request.body as any) || {};
    const { id } = body;
    if (!id) {
      return { code: 1, data: null, message: 'id is required' };
    }
    const row = await ToolConfig.findByPk(Number(id));
    if (!row) {
      return { code: 1, data: null, message: 'Tool not found' };
    }
    const enabled = typeof body.enabled === 'boolean'
      ? body.enabled
      : !(row as any).enabled;
    await row.update({ enabled });
    return { code: 0, data: row, message: enabled ? 'Enabled' : 'Disabled' };
  });

  // POST /api/admin/tools/sync_catalog - manually re-run the catalog sync
  // (adds newly-defined tools; existing rows are left untouched)
  fastify.post('/tools/sync_catalog', async () => {
    await syncCatalog();
    const total = await ToolConfig.count();
    return { code: 0, data: { total }, message: 'Catalog synced' };
  });
}