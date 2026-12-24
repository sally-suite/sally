import { FastifyInstance } from 'fastify';
import ImageModelConfigs, { ImageCapability } from '../models/image_model_configs';
import { buildImageModelCatalog, resetImageModelCache } from '../service/image-model';
import { buildImageProviderCatalog } from '../llm/image/provider-catalog';

/** 掩码值：审计日志（onResponse hook 记录 request.body）中的 apiKey 以此代替明文 */
const MASKED_API_KEY = '******';

function normalizeCaps(body: any): ImageCapability[] {
    if (Array.isArray(body.capabilities) && body.capabilities.length > 0) {
        return body.capabilities;
    }
    const caps: ImageCapability[] = [];
    if (body.capabilityEdit) caps.push('edit');
    if (body.capabilityGenerate !== false) caps.push('generate');
    return caps.length > 0 ? caps : ['generate'];
}

export async function registerAdminImageModelRoutes(fastify: FastifyInstance) {
  // Built-in provider + model catalog for the admin setup UI.
  fastify.post('/image_models/provider_catalog', async () => {
    return { code: 0, data: buildImageProviderCatalog(), message: '' };
  });

  fastify.get('/image_models/provider_catalog', async () => ({ code: 0, data: '', message: '' }));

  fastify.post('/image_models/get_models', async () => {
    const list = await ImageModelConfigs.findAll();
    return { code: 0, data: buildImageModelCatalog(list), message: '' };
  });

  fastify.get('/image_models/get_models', async () => ({ code: 0, data: '', message: '' }));

  fastify.post('/image_models/add_model', async (request) => {
    const body = request.body as any;
    const { id, model, provider, baseUrl, apiKey, adapter } = body;
    const capabilities = normalizeCaps(body);

    if (!model) {
      return { code: 1, data: null, message: 'model name is required' };
    }
    if (capabilities.length === 0) {
      return { code: 1, data: null, message: 'at least one capability (generate or edit) is required' };
    }

    let result = null;
    const fields = {
      model,
      provider,
      baseUrl,
      apiKey,
      adapter: adapter || 'openai-generations',
      capabilities,
    };

    try {
      if (id && typeof id === 'number') {
        await ImageModelConfigs.update(fields, { where: { id } });
        result = await ImageModelConfigs.findByPk(id);
      } else {
        [result] = await ImageModelConfigs.findOrCreate({
          where: { provider, model },
          defaults: fields,
        });
        if (result && result.model !== model) {
          await result.update(fields);
        }
      }
    } catch (err: any) {
      return { code: 1, data: null, message: err?.message || 'failed to save image model' };
    }

    resetImageModelCache();

    // 审计日志脱敏：onResponse hook 会记录 request.body
    if (body.apiKey) body.apiKey = MASKED_API_KEY;

    return { code: 0, data: result, message: '' };
  });

  fastify.get('/image_models/add_model', async () => ({ code: 0, data: '', message: '' }));

  fastify.post('/image_models/remove_model', async (request) => {
    const body = request.body as any;
    const { id, model, provider } = body;
    const deletedRows = id
      ? await ImageModelConfigs.destroy({ where: { id } })
      : await ImageModelConfigs.destroy({ where: { provider, model } });
    resetImageModelCache();
    return { code: 0, data: deletedRows, message: 'delete success' };
  });

  fastify.get('/image_models/remove_model', async () => ({ code: 0, data: '', message: '' }));

  fastify.post('/image_models/set_default_generate', async (request) => {
    const { id } = request.body as any;
    if (!id) return { code: 1, data: null, message: 'id required' };
    const row = await ImageModelConfigs.findByPk(id);
    if (!row) return { code: 1, data: null, message: 'model not found' };
    if (!(row.capabilities || []).includes('generate')) {
      return { code: 1, data: null, message: 'model does not support generate' };
    }
    await ImageModelConfigs.update({ isDefaultGenerate: false }, { where: {} });
    await row.update({ isDefaultGenerate: true });
    resetImageModelCache();
    return { code: 0, data: row, message: '' };
  });

  fastify.get('/image_models/set_default_generate', async () => ({ code: 0, data: '', message: '' }));

  fastify.post('/image_models/set_default_edit', async (request) => {
    const { id } = request.body as any;
    if (!id) return { code: 1, data: null, message: 'id required' };
    const row = await ImageModelConfigs.findByPk(id);
    if (!row) return { code: 1, data: null, message: 'model not found' };
    if (!(row.capabilities || []).includes('edit')) {
      return { code: 1, data: null, message: 'model does not support edit' };
    }
    await ImageModelConfigs.update({ isDefaultEdit: false }, { where: {} });
    await row.update({ isDefaultEdit: true });
    resetImageModelCache();
    return { code: 0, data: row, message: '' };
  });

  fastify.get('/image_models/set_default_edit', async () => ({ code: 0, data: '', message: '' }));
}
