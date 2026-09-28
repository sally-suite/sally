import { FastifyInstance } from 'fastify';
import Models from '../models/user_models';
import ModelConfig from '../models/model_configs';
import { resetModelConfigCache } from '../service/model-config';

/**
 * Admin model-management routes. Registered inside the admin plugin so they
 * inherit the /api/admin/* isAdmin guard (see routes/admin.ts).
 *
 * Two concerns live here:
 *  1. `/models/*`          – the configured models themselves (user_models).
 *  2. `/models/configs/*`  – global default per-model config (model_configs).
 */
export async function registerAdminModelRoutes(fastify: FastifyInstance) {
  // ── Models ───────────────────────────────────────────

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
      return { code: 0, data: '', message: 'id is required' };
    }

    const deletedRows = await Models.destroy({
      where: { provider, model },
    });

    // Cascade: remove the global default config for this model too.
    await ModelConfig.destroy({ where: { provider, model } });
    resetModelConfigCache(provider, model);

    return { code: 0, data: deletedRows, message: 'delete success' };
  });

  fastify.get('/models/remove_model', async () => ({ code: 0, data: '', message: '' }));

  // ── Model Configs (global defaults) ──────────────────

  // POST /api/admin/models/configs/get_configs - list all global model configs
  fastify.post('/models/configs/get_configs', async () => {
    const list = await ModelConfig.findAll({ order: [['provider', 'ASC'], ['model', 'ASC']] });
    return { code: 0, data: list, message: '' };
  });

  fastify.get('/models/configs/get_configs', async () => ({ code: 0, data: [], message: '' }));

  // POST /api/admin/models/configs/save_config - create or update a config
  fastify.post('/models/configs/save_config', async (request) => {
    const body = (request.body as any) || {};
    const { provider, model } = body;
    if (!provider || !model) {
      return { code: 1, data: null, message: 'provider and model are required' };
    }

    const defaults = {
      temperature: 0.7,
      max_tokens: 65536,
      enable_thinking: false,
      reasoning_effort: 'medium',
      locked: false,
      self_hosted_compat: false,
    };

    const data = {
      provider,
      model,
      temperature: Number.isFinite(Number(body.temperature)) ? Number(body.temperature) : defaults.temperature,
      max_tokens: Number.isInteger(Number(body.max_tokens)) ? Number(body.max_tokens) : defaults.max_tokens,
      enable_thinking: typeof body.enable_thinking === 'boolean' ? body.enable_thinking : defaults.enable_thinking,
      reasoning_effort: typeof body.reasoning_effort === 'string' ? body.reasoning_effort : defaults.reasoning_effort,
      locked: typeof body.locked === 'boolean' ? body.locked : defaults.locked,
      self_hosted_compat: typeof body.self_hosted_compat === 'boolean' ? body.self_hosted_compat : defaults.self_hosted_compat,
    };

    const [config, created] = await ModelConfig.findOrCreate({
      where: { provider, model },
      defaults: data,
    });
    if (!created) {
      await config.update(data);
    }

    // Invalidate the chat-proxy config cache so changes take effect immediately.
    resetModelConfigCache(provider, model);

    return { code: 0, data: config, message: created ? 'Created' : 'Updated' };
  });

  fastify.get('/models/configs/save_config', async () => ({ code: 0, data: null, message: '' }));

  // POST /api/admin/models/configs/remove_config - delete a config
  fastify.post('/models/configs/remove_config', async (request) => {
    const body = (request.body as any) || {};
    const { provider, model } = body;
    if (!provider || !model) {
      return { code: 1, data: null, message: 'provider and model are required' };
    }
    await ModelConfig.destroy({ where: { provider, model } });
    resetModelConfigCache(provider, model);
    return { code: 0, data: 1, message: 'Deleted' };
  });

  fastify.get('/models/configs/remove_config', async () => ({ code: 0, data: null, message: '' }));
}
