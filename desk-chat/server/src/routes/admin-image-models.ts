import { FastifyInstance } from 'fastify';
import UserImageModels, { ImageCapability } from '../models/user_image_models';
import { buildImageModelCatalog, resetImageModelCache } from '../service/image-model';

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
  fastify.post('/image_models/get_models', async () => {
    const list = await UserImageModels.findAll();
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

    const email = request.userEmail || '';
    let result = null;
    const fields = {
      model,
      provider,
      baseUrl,
      apiKey,
      adapter: adapter || 'openai-generations',
      capabilities,
      email,
    };

    if (id && typeof id === 'number') {
      await UserImageModels.update(fields, { where: { id } });
      result = await UserImageModels.findByPk(id);
    } else {
      [result] = await UserImageModels.findOrCreate({
        where: { provider, email, model },
        defaults: fields,
      });
      if (result && result.model !== model) {
        await result.update(fields);
      }
    }

    resetImageModelCache();
    return { code: 0, data: result, message: '' };
  });

  fastify.get('/image_models/add_model', async () => ({ code: 0, data: '', message: '' }));

  fastify.post('/image_models/remove_model', async (request) => {
    const body = request.body as any;
    const { id, model, provider } = body;
    const deletedRows = id
      ? await UserImageModels.destroy({ where: { id } })
      : await UserImageModels.destroy({ where: { provider, model } });
    resetImageModelCache();
    return { code: 0, data: deletedRows, message: 'delete success' };
  });

  fastify.get('/image_models/remove_model', async () => ({ code: 0, data: '', message: '' }));

  fastify.post('/image_models/set_default_generate', async (request) => {
    const { id } = request.body as any;
    if (!id) return { code: 1, data: null, message: 'id required' };
    const row = await UserImageModels.findByPk(id);
    if (!row) return { code: 1, data: null, message: 'model not found' };
    if (!(row.capabilities || []).includes('generate')) {
      return { code: 1, data: null, message: 'model does not support generate' };
    }
    await UserImageModels.update({ isDefaultGenerate: false }, { where: {} });
    await row.update({ isDefaultGenerate: true });
    resetImageModelCache();
    return { code: 0, data: row, message: '' };
  });

  fastify.get('/image_models/set_default_generate', async () => ({ code: 0, data: '', message: '' }));

  fastify.post('/image_models/set_default_edit', async (request) => {
    const { id } = request.body as any;
    if (!id) return { code: 1, data: null, message: 'id required' };
    const row = await UserImageModels.findByPk(id);
    if (!row) return { code: 1, data: null, message: 'model not found' };
    if (!(row.capabilities || []).includes('edit')) {
      return { code: 1, data: null, message: 'model does not support edit' };
    }
    await UserImageModels.update({ isDefaultEdit: false }, { where: {} });
    await row.update({ isDefaultEdit: true });
    resetImageModelCache();
    return { code: 0, data: row, message: '' };
  });

  fastify.get('/image_models/set_default_edit', async () => ({ code: 0, data: '', message: '' }));
}