import { FastifyInstance } from 'fastify';
import UserImageModels from '../models/user_image_models';
import { buildImageModelCatalog, resetImageModelCache } from '../service/image-model';

export async function imageModelsRoutes(fastify: FastifyInstance) {
  fastify.post('/get_models', async () => {
    const list = await UserImageModels.findAll();
    return { code: 0, data: buildImageModelCatalog(list), message: '' };
  });

  fastify.get('/get_models', async () => ({ code: 0, data: '', message: '' }));
}