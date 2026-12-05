import { FastifyInstance } from 'fastify';
import bookmarks from '../models/bookmarks';
import { localDeskRecordEmail } from '../utils/local-data-scope';

export async function bookmarkRoutes(fastify: FastifyInstance) {
  const recordEmail = () => localDeskRecordEmail();

  // POST /api/bookmark/add_bookmark
  fastify.post('/add_bookmark', async (request) => {
    const { name, description, data, type, agent } = request.body as any;
    const bookmark = await bookmarks.create({ name, description, email: recordEmail(), data, type, agent });
    return { code: 0, data: bookmark, message: '' };
  });

  fastify.get('/add_bookmark', async () => ({ code: 0, data: null, message: '' }));

  // POST /api/bookmark/get_bookmarks
  fastify.post('/get_bookmarks', async (request) => {
    const { limit = 9999, offset = 0, type, agent } = request.body as any;
    const where: any = { type };
    if (agent !== 'all') {
      where.agent = agent;
    }
    const list = await bookmarks.findAll({
      order: [['createdAt', 'DESC']],
      limit: Number(limit),
      offset: Number(offset),
      where,
    });
    return { code: 0, data: list, message: '' };
  });

  fastify.get('/get_bookmarks', async () => ({ code: 0, data: null, message: '' }));

  // POST /api/bookmark/remove_bookmark
  fastify.post('/remove_bookmark', async (request) => {
    const { id } = request.body as any;
    const deletedRows = await bookmarks.destroy({ where: { id } });
    return { code: 0, data: deletedRows, message: '' };
  });

  fastify.get('/remove_bookmark', async () => ({ code: 0, data: null, message: '' }));
}