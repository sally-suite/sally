import { FastifyInstance } from 'fastify';
import bookmarks from '../models/bookmarks';

export async function bookmarkRoutes(fastify: FastifyInstance) {
  // POST /api/bookmark/add_bookmark
  fastify.post('/add_bookmark', async (request) => {
    const email = request.headers['email'] || '';
    const { name, description, data, type, agent } = request.body as any;
    const bookmark = await bookmarks.create({ name, description, email, data, type, agent });
    return { code: 0, data: bookmark, message: '' };
  });

  fastify.get('/add_bookmark', async () => ({ code: 0, data: null, message: '' }));

  // POST /api/bookmark/get_bookmarks
  fastify.post('/get_bookmarks', async (request) => {
    const email = request.headers['email'] || '';
    const { limit = 9999, offset = 0, type, agent } = request.body as any;
    let list = [];
    const where: any = { type, email };
    if (agent !== 'all') {
      where.agent = agent;
    }
    list = await bookmarks.findAll({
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
    const email = request.headers['email'] || '';
    const { id } = request.body as any;
    const deletedRows = await bookmarks.destroy({ where: { id, email } });
    return { code: 0, data: deletedRows, message: '' };
  });

  fastify.get('/remove_bookmark', async () => ({ code: 0, data: null, message: '' }));
}
