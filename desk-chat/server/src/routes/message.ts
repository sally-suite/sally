import { FastifyInstance } from 'fastify';
import conversations from '../models/conversations';
import messages from '../models/messages';

const c: any = conversations;
const m: any = messages;

export async function messageRoutes(fastify: FastifyInstance) {
  // GET /api/message/get_conversations
  fastify.get('/get_conversations', async (request) => {
    const { limit = 50, offset = 0 } = request.query as any;
    const list = await c.findAll({
      order: [['createdAt', 'DESC']],
      limit: Number(limit),
      offset: Number(offset),
    });
    return { code: 0, data: list, message: '' };
  });

  fastify.post('/get_conversations', async (request) => {
    const { limit = 50, offset = 0 } = request.body as any;
    const list = await c.findAll({
      order: [['createdAt', 'DESC']],
      limit: Number(limit),
      offset: Number(offset),
    });
    return { code: 0, data: list, message: '' };
  });

  // GET /api/message/get_messages
  fastify.get('/get_messages', async (request) => {
    const { conversationId, limit = 50, offset = 0 } = request.query as any;
    let list = [];
    if (conversationId) {
      list = await m.findAll({
        where: { conversationId: Number(conversationId) },
        order: [['createdAt', 'ASC']],
        limit: Number(limit),
        offset: Number(offset),
      });
    } else {
      list = await m.findAll({
        order: [['createdAt', 'DESC']],
        limit: Number(limit),
        offset: Number(offset),
      });
    }
    return { code: 0, data: list, message: '' };
  });

  // POST /api/message/sent_message
  fastify.post('/sent_message', async (request) => {
    const email = request.headers['email'] || '';
    const { conversationId, receiverId, content, senderId, model, agent, platform = '' } = request.body as any;

    await m.create({
      conversationId,
      senderId,
      receiverId,
      agent,
      model,
      content,
      timestamp: new Date(),
    });

    await c.findOrCreate({
      where: { conversationId },
      defaults: {
        conversationId,
        conversationName: platform + '_' + email,
        createdBy: senderId,
        creationDate: new Date(),
      },
    });

    return { code: 0, message: '' };
  });
}
