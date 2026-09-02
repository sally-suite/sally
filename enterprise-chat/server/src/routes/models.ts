import { FastifyInstance } from 'fastify';
import Models from '../models/user_models';
import Providers from '../models/user_providers';
import { resetModelCache } from '../service/model';
import { getGlobalModelConfig } from '../service/model-config';
import OpenAI from 'openai';

export async function modelsRoutes(fastify: FastifyInstance) {
  // POST /api/models/add_model
  fastify.post('/add_model', async (request) => {
    const { id, model, provider, baseUrl } = request.body as any;
    if (!model) {
      return { code: 1, data: null, message: 'model name is required' };
    }
    let result = null;
    if (id && typeof id === 'number') {
      await Models.update({ model, provider, baseUrl }, { where: { id } });
      result = await Models.findByPk(id);
    } else {
      const email = request.userEmail;
      [result] = await Models.findOrCreate({
        where: { provider, email, model, baseUrl },
        defaults: { provider, email, model, baseUrl },
      });
    }
    return { code: 0, data: result, message: '' };
  });

  fastify.get('/add_model', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/models/get_models
  fastify.post('/get_models', async () => {
    // Self-hosted build: always return locally configured models.
    const list = await Models.findAll();
    const formatted = list.map((item: any) => ({
      id: item.model,
      model: item.model,
      name: item.name || item.model,
      provider: item.provider || '',
      baseUrl: item.baseUrl || '',
      // apiKey: item.apiKey || '',
      needCredits: [],
      credits: 0,
      version: '',
    }));
    return { code: 0, data: formatted, message: '' };
  });

  fastify.get('/get_models', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/models/add_provider
  fastify.post('/add_provider', async (request) => {
    const email = request.userEmail;
    const { id, name, baseUrl, apiKey } = request.body as any;
    if (!apiKey) {
      return { code: 1, data: null, message: 'api key is required' };
    }

    const existing = await Providers.findByPk(id);
    let providerData;
    if (existing) {
      await Providers.update({ name, baseUrl, apiKey }, { where: { id } });
      await Models.update({ apiKey }, { where: { provider: id } });
      await resetModelCache();
      providerData = await Providers.findByPk(id);
    } else {
      providerData = await Providers.create({ id, name, baseUrl, apiKey });
    }

    return {
      code: 0,
      data: {
        id: providerData.id,
        name: providerData.name,
        baseUrl: providerData.baseUrl,
        apiKey: providerData.apiKey,
        siteUrl: '',
      },
      message: '',
    };
  });

  fastify.get('/add_provider', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/models/get_providers
  fastify.post('/get_providers', async () => {
    const list = await Providers.findAll();
    return { code: 0, data: list, message: '' };
  });

  fastify.get('/get_providers', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/models/get_provider_models
  fastify.post('/get_provider_models', async (request) => {
    const { providerId } = request.body as any;
    const result = await Providers.findOne({ where: { id: providerId } });
    if (!result) {
      return { code: 0, data: [], message: 'Provider not found' };
    }
    // If the upstream model list fails (bad key/baseUrl/network), return an
    // empty list instead of throwing a 500 so the UI stays usable.
    try {
      const openai = new OpenAI({ apiKey: result.apiKey, baseURL: result.baseUrl });
      const list = await openai.models.list();
      return { code: 0, data: list.data, message: '' };
    } catch (error) {
      return { code: 0, data: [], message: 'Failed to load models' };
    }
  });

  fastify.get('/get_provider_models', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/models/remove_model
  fastify.post('/remove_model', async (request) => {
    const email = request.userEmail;
    const { id, model, provider = '' } = request.body as any;
    if (id) {
      const deletedRows = await Models.destroy({ where: { id } });
      return { code: 0, data: deletedRows, message: 'delete success' };
    }
    const deletedRows = await Models.destroy({ where: { model, email, provider } });
    return { code: 0, data: deletedRows, message: 'delete success' };
  });

  fastify.get('/remove_model', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/models/remove_provider
  fastify.post('/remove_provider', async (request) => {
    const { id = '' } = request.body as any;
    const deletedRows = await Providers.destroy({ where: { id } });
    return { code: 0, data: deletedRows, message: 'delete success' };
  });

  fastify.get('/remove_provider', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/models/get_model_config
  // User-facing endpoint: return the admin-managed global config for a model
  // (parameters only — no apiKey or other sensitive fields). `locked` tells
  // the client UI to disable editing; enforcement happens server-side in
  // /api/chat_proxy regardless.
  fastify.post('/get_model_config', async (request) => {
    const { provider = '', model = '' } = (request.body as any) || {};
    if (!provider || !model) {
      return { code: 1, data: null, message: 'provider and model are required' };
    }
    const config = await getGlobalModelConfig(provider, model);
    if (!config) {
      return { code: 0, data: null, message: '' };
    }
    return {
      code: 0,
      data: {
        temperature: config.temperature,
        max_tokens: config.max_tokens,
        enable_thinking: config.enable_thinking,
        reasoning_effort: config.reasoning_effort,
        locked: config.locked,
      },
      message: '',
    };
  });

  fastify.get('/get_model_config', async () => ({ code: 0, data: null, message: '' }));
}
