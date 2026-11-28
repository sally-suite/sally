import { FastifyInstance } from 'fastify';
import { relayTunnelManager } from '../relay/manager';

/**
 * Relay 隧道管理接口（本机 UI 调用，docs 第 6.2 节）：
 * - GET  /api/relay/status   设备身份 + 各企业源隧道状态
 * - POST /api/relay/enabled  「允许移动端控制」开关（默认关）
 * - POST /api/relay/rename   设备重命名
 */
export async function relayRoutes(fastify: FastifyInstance) {
    fastify.get('/status', async () => {
        const status = await relayTunnelManager.getStatus();
        return { code: 0, data: status };
    });

    fastify.post('/enabled', async (request, reply) => {
        const enabled = !!(request.body as any)?.enabled;
        const status = await relayTunnelManager.setEnabled(enabled);
        fastify.log.info(`relay tunnel ${enabled ? 'enabled' : 'disabled'}`);
        return { code: 0, data: status };
    });

    fastify.post('/rename', async (request, reply) => {
        const deviceName = String((request.body as any)?.deviceName || '');
        if (!deviceName.trim()) {
            return reply.code(400).send({ code: 400, message: 'deviceName is required' });
        }
        const status = await relayTunnelManager.renameDevice(deviceName);
        return { code: 0, data: status };
    });
}
