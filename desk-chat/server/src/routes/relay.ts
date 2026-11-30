import { FastifyInstance } from 'fastify';
import { relayTunnelManager } from '../relay/manager';
import { listActiveEnterpriseSources } from '../service/sources';

/**
 * Relay 隧道管理接口（本机 UI 调用，docs 第 6.2 节）：
 * - GET  /api/relay/status         设备身份 + 各企业源隧道状态
 * - POST /api/relay/enabled        「允许移动端控制」开关（默认关）
 * - POST /api/relay/rename         设备重命名
 * - GET  /api/relay/mobile-clients 经中继访问本机的客户端（docs 14.2 A#2）
 */

/** 活动记录单次拉取的超时：企业服不可达时不能让设置页一直转圈 */
const ACTIVITY_TIMEOUT_MS = 8_000;

interface EnterpriseActivityDevice {
    deviceId: string;
    deviceName: string;
    platform?: string;
    revoked?: boolean;
    totalRequests?: number;
    lastAt?: string;
    clients?: Array<{
        ip?: string;
        userAgent?: string;
        requests?: number;
        lastAt?: string;
        lastPath?: string;
        methods?: string[];
    }>;
}

/**
 * 逐企业源拉取中继访问记录。
 *
 * 手机端不落 `relay_devices`（它不是受控设备，只是同账号 JWT 调用方），所以本机看不到
 * 「已授权移动会话」这类授权关系——唯一的事实源是企业服的 relay 审计。企业侧接口按调用方
 * 账号返回该账号**全部设备**的记录，这里只保留本机 deviceId 的那一条。
 */
async function fetchRelayActivity(days: number, deviceId: string) {
    const sources = await listActiveEnterpriseSources();
    const results = await Promise.allSettled(sources.map(async (source) => {
        const base = String(source.baseUrl || '').replace(/\/+$/, '').replace(/^http:\/\/localhost(:)/i, 'http://127.0.0.1$1');
        const resp = await fetch(`${base}/api/relay/activity?days=${days}`, {
            headers: { Authorization: `Bearer ${source.credential}` },
            signal: AbortSignal.timeout(ACTIVITY_TIMEOUT_MS),
        });
        const json: any = await resp.json().catch(() => null);
        if (!resp.ok || !json || json.code !== 0) {
            throw new Error(json?.message || `HTTP ${resp.status}`);
        }
        return json.data as { days: number; since: string; scanned: number; truncated: boolean; devices: EnterpriseActivityDevice[] };
    }));

    return {
        deviceId,
        days,
        sources: sources.map((source, i) => {
            const settled = results[i];
            if (settled.status !== 'fulfilled') {
                return {
                    sourceId: source.id,
                    label: source.label,
                    ok: false,
                    error: (settled.reason as any)?.message || 'unreachable',
                    devices: [] as EnterpriseActivityDevice[],
                };
            }
            return {
                sourceId: source.id,
                label: source.label,
                ok: true,
                error: '',
                devices: (settled.value.devices || []).filter((d) => d.deviceId === deviceId),
            };
        }),
    };
}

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

    // 经中继访问本机的客户端（手机端 / 企业端 Web）：本机 UI 只查本机 deviceId 的记录
    fastify.get('/mobile-clients', async (request, reply) => {
        const { deviceId } = await relayTunnelManager.getStatus();
        const raw = Number((request.query as any)?.days);
        const days = Number.isFinite(raw) ? Math.min(30, Math.max(1, Math.round(raw))) : 7;
        try {
            const data = await fetchRelayActivity(days, deviceId);
            return { code: 0, data };
        } catch (err: any) {
            fastify.log.error(`relay activity fetch failed: ${err?.message || err}`);
            return reply.code(502).send({ code: 502, message: err?.message || 'failed to load relay activity' });
        }
    });
}
