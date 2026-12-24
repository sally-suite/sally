import { FastifyInstance } from 'fastify';
import ImageModelConfigs from '../models/image_model_configs';
import { buildImageModelCatalog, resetImageModelCache } from '../service/image-model';

export async function imageModelsRoutes(fastify: FastifyInstance) {
  fastify.post('/get_models', async () => {
    const list = await ImageModelConfigs.findAll();
    return { code: 0, data: buildImageModelCatalog(list), message: '' };
  });

  fastify.get('/get_models', async () => ({ code: 0, data: '', message: '' }));
}