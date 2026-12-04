import { FastifyInstance, FastifyRequest } from 'fastify';

const REMOTE_VERSION_API = 'https://www.sally.bot/api/version';

export async function versionRoutes(fastify: FastifyInstance) {
	fastify.get('/version', async (request: FastifyRequest, reply) => {
		const { lang } = request.query as { lang?: string };
		const url = `${REMOTE_VERSION_API}?lang=${encodeURIComponent(lang || 'zh-CN')}`;

		try {
			const res = await fetch(url);
			const data = await res.json();
			return reply.send(data);
		} catch (err: unknown) {
			request.log.error({ err }, 'Failed to fetch remote version');
			return reply.code(502).send({ error: 'Failed to fetch version info' });
		}
	});
}