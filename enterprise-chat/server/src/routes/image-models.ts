import { FastifyInstance } from 'fastify';
import ImageModelConfigs from '../models/image_model_configs';
import { buildImageModelCatalog } from '../service/image-model';

export async function imageModelsRoutes(fastify: FastifyInstance) {
  fastify.post('/get_models', async () => {
    const list = await ImageModelConfigs.findAll();
    const catalog = buildImageModelCatalog(list);
    // Multi-tenant: never expose upstream credentials to non-admin clients.
    const strip = (row: any) => (row ? { ...row, apiKey: undefined } : row);
    return {
      code: 0,
      data: {
        list: (catalog.list || []).map(strip),
        defaultGenerate: strip(catalog.defaultGenerate),
        defaultEdit: strip(catalog.defaultEdit),
      },
      message: '',
    };
  });

  fastify.get('/get_models', async () => ({ code: 0, data: '', message: '' }));
}
