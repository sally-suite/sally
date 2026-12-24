import { FastifyInstance } from 'fastify';
import Models from '../models/user_models';
import { resetModelCache } from '../service/model';

/**
 * 桌面版管理后台 — 模型管理路由。
 * 注册在 /api/admin 前缀下（见 routes/admin.ts）。
 */
export async function registerAdminModelRoutes(fastify: FastifyInstance) {
  // POST /api/admin/models/get_models
  fastify.post('/models/get_models', async () => {
    const list = await Models.findAll();
    return { code: 0, data: list, message: '' };
  });

  fastify.get('/models/get_models', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/admin/models/add_model
  fastify.post('/models/add_model', async (request) => {
    const body = request.body as any;
    const { id, model, provider, baseUrl, apiKey } = body;

    if (!model) {
      return { code: 1, data: null, message: 'model name is required' };
    }

    let result = null;
    if (id && typeof id === 'number') {
      await Models.update({ model, provider, baseUrl, apiKey }, { where: { id } });
      result = await Models.findByPk(id);
    } else {
      [result] = await Models.findOrCreate({
        where: { provider, email: request.userEmail || '', model, baseUrl, apiKey },
        defaults: { provider, email: request.userEmail || '', model, baseUrl, apiKey },
      });
    }

    return { code: 0, data: result, message: '' };
  });

  fastify.get('/models/add_model', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/admin/models/remove_model
  fastify.post('/models/remove_model', async (request) => {
    const body = request.body as any;
    const { provider, model } = body;

    if (!model) {
      return { code: 1, data: null, message: 'model is required' };
    }

    const deletedRows = await Models.destroy({
      where: { provider, model },
    });

    return { code: 0, data: deletedRows, message: 'delete success' };
  });

  fastify.get('/models/remove_model', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/admin/models/reset_cache — 清除模型缓存
  fastify.post('/models/reset_cache', async () => {
    resetModelCache();
    return { code: 0, data: true, message: '' };
  });

  fastify.get('/models/reset_cache', async () => ({ code: 0, data: '', message: '' }));
}
