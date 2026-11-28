import Fastify from 'fastify';
import jwt from '@fastify/jwt';
import { config } from 'dotenv';
import path from 'path';
import { initDatabase } from './plugins/database';
import { JWT_SECRET } from './constants/site';
import { attachRelayGateway } from './relay/gateway';
import { REDIS_URL, RELAY_INSTANCE_ID } from './relay/device-registry';

// 与业务进程一致：加载 server/.env，不依赖 cwd
config({ path: path.resolve(__dirname, '../.env') });

/**
 * 独立 relay-gateway 进程入口（docs 12.2 Phase 2 部署形态之一）：
 * - 只承载桌面端 /relay WS 长连接 + 帧转发 + 设备注册行读写（DB 用于授权关系），
 *   不起业务 API、不伺服静态资源；
 * - 必须设置 REDIS_URL：presence 与帧总线均依赖 Redis，否则退化为
 *   「独立进程自带一套内存注册表」，业务进程无法看到这里的设备（启动时告警）；
 * - nginx 将 /relay 升级请求代理到本进程端口（RELAY_GATEWAY_PORT，默认 3100），
 *   /api/* 仍走业务实例。业务实例本身也可接受 WS，两种形态可混跑。
 */

const PORT = parseInt(process.env.RELAY_GATEWAY_PORT || '3100', 10);
const HOST = process.env.HOST || '127.0.0.1';

async function start() {
    if (!REDIS_URL) {
        console.warn('[relay-gateway] REDIS_URL 未设置：本进程将与业务进程各自维护独立注册表，设备互不可见。多实例部署必须配置 REDIS_URL。');
    }
    const app = Fastify({ logger: { level: process.env.NODE_ENV === 'development' ? 'info' : 'warn' } });

    // WS 握手鉴权仅需 jwt.verify（与业务进程同一 JWT_SECRET）
    await app.register(jwt, { secret: JWT_SECRET });
    app.get('/health', async () => ({ status: 'ok', instanceId: RELAY_INSTANCE_ID }));

    // 设备首次连接的授权行读写依赖 DB
    await initDatabase();

    await app.listen({ port: PORT, host: HOST });
    console.log(`🔌 Relay gateway running at ws://${HOST}:${PORT}/relay (instance ${RELAY_INSTANCE_ID})`);
    attachRelayGateway(app);
}

start().catch((err) => {
    console.error('[relay-gateway] failed to start:', err);
    process.exit(1);
});
