import { FastifyInstance } from 'fastify';
import { SITE_NAME } from '../constants/site';
import pkg from '../../package.json';

export async function versionRoutes(fastify: FastifyInstance) {
	// GET /api/version – local version info (no remote call in self-hosted build).
	fastify.get('/version', async () => {
		return {
			code: 0,
			data: {
				name: SITE_NAME,
				version: pkg.version || '0.1.0',
				build: 'self-hosted',
				updatedAt: new Date().toISOString(),
			},
			message: '',
		};
	});
}
