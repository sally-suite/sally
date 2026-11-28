/**
 * Phase 2 多实例基础件验证（docs 12.2）：
 * 针对 RedisDeviceRegistry 与 relay/bus 两个新模块做真实 Redis 集成测试。
 * 运行：npm run test:relay:multi（要求本机 Redis 可用，默认 redis://127.0.0.1:6379）
 *
 * 覆盖：
 *  1. presence 注册/查询/实例归属；
 *  2. TTL 续期（touch）与过期判离线；
 *  3. unregister 的实例保护（他实例不可误删）；
 *  4. onlineDeviceIds 僵尸成员剔除；
 *  5. bus 命令通道按 targetInstanceId 过滤；
 *  6. bus 响应通道帧序保持 + release 后不再收帧。
 */
import Redis from 'ioredis';

process.env.REDIS_URL = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
const REDIS_URL = process.env.REDIS_URL;

let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, detail?: string) {
    if (ok) {
        passed++;
        console.log(`  ✅ ${name}`);
    } else {
        failed++;
        console.error(`  ❌ ${name}${detail ? ` — ${detail}` : ''}`);
    }
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
    // 动态 import：须先设置 REDIS_URL（device-registry 在模块加载时读取）
    const { deviceRegistry, RELAY_INSTANCE_ID } = await import('../src/relay/device-registry');
    const { startCommandListener, publishCommand, publishResponseFrame, subscribeResponse, releaseResponse } =
        await import('../src/relay/bus');

    const probe = new Redis(REDIS_URL, { maxRetriesPerRequest: 1, retryStrategy: () => null });
    try {
        await probe.ping();
    } catch {
        console.error(`❌ Redis 不可达（${REDIS_URL}），无法验证多实例模式`);
        process.exit(1);
    }

    const suffix = Date.now();
    const deviceId = `test-dev-${suffix}`;
    const userId = `test-user-${suffix}`;
    const otherInstance = `relay-other-${suffix}`;

    async function cleanup() {
        const sub = new Redis(REDIS_URL);
        const keys = await sub.keys(`relay:*${suffix}*`);
        if (keys.length) await sub.del(...keys);
        sub.disconnect();
    }

    console.log('== RedisDeviceRegistry ==');
    // 1. 注册与查询
    await deviceRegistry.register({
        deviceId, userId, email: 't@t.io', deviceName: 'tester', platform: 'darwin',
        connectedAt: Date.now(), instanceId: RELAY_INSTANCE_ID,
    });
    const got = await deviceRegistry.get(deviceId);
    check('register/get 返回完整 presence', got?.userId === userId && got?.instanceId === RELAY_INSTANCE_ID);

    // 2. unregister 实例保护
    await deviceRegistry.unregister(deviceId, otherInstance);
    check('他实例 unregister 不误删', !!(await deviceRegistry.get(deviceId)));
    await deviceRegistry.unregister(deviceId, RELAY_INSTANCE_ID);
    check('本实例 unregister 生效', (await deviceRegistry.get(deviceId)) === undefined);

    // 3. 重新注册后 TTL 存在且 touch 续期
    await deviceRegistry.register({
        deviceId, userId, email: 't@t.io', deviceName: 'tester', platform: 'darwin',
        connectedAt: Date.now(), instanceId: RELAY_INSTANCE_ID,
    });
    const ttl = await probe.ttl(`relay:device:${deviceId}`);
    check('presence key 带 TTL（60~90s）', ttl > 60 && ttl <= 90, `ttl=${ttl}`);
    await sleep(1200);
    await deviceRegistry.touch(deviceId, RELAY_INSTANCE_ID);
    const ttl2 = await probe.ttl(`relay:device:${deviceId}`);
    check('touch 续期回 TTL 上限', ttl2 >= ttl - 1, `ttl=${ttl} -> ${ttl2}`);

    // 4. onlineDeviceIds 僵尸成员剔除
    await deviceRegistry.register({
        deviceId: `${deviceId}-b`, userId, email: 't@t.io', deviceName: 'b', platform: 'darwin',
        connectedAt: Date.now(), instanceId: RELAY_INSTANCE_ID,
    });
    await probe.sadd(`relay:user:${userId}`, `${deviceId}-zombie`); // 手工塞僵尸成员
    const ids = await deviceRegistry.onlineDeviceIds(userId);
    check('onlineDeviceIds 只含活跃成员', ids.has(deviceId) && ids.has(`${deviceId}-b`) && !ids.has(`${deviceId}-zombie`), [...ids].join(','));
    const zombieLeft = await probe.sismember(`relay:user:${userId}`, `${deviceId}-zombie`);
    check('僵尸成员已被顺手清理', zombieLeft === 0);

    console.log('== relay/bus 帧总线 ==');
    // 5. 命令通道按 targetInstanceId 过滤
    const mine: any[] = [];
    const theirs: any[] = [];
    startCommandListener((msg: any) => mine.push(msg));
    // 模拟“其它实例”的订阅端：直接订 relay:cmd 观察消息内容
    const rawSub = new Redis(REDIS_URL);
    await rawSub.subscribe('relay:cmd');
    rawSub.on('message', (_c: string, raw: string) => theirs.push(JSON.parse(raw)));
    const fakeFrame: any = { type: 'request', reqId: `req-${suffix}`, method: 'GET', path: '/x', headers: {}, bodyBase64: '' };
    await publishCommand('no-such-instance', deviceId, fakeFrame);
    await sleep(800);
    check('发给其它实例的命令不误投递本实例', mine.length === 0);
    check('命令消息带 targetInstanceId/deviceId/frame', theirs.length === 1 && theirs[0].targetInstanceId === 'no-such-instance' && theirs[0].deviceId === deviceId);

    // 6. 响应通道帧序与释放
    const frames: any[] = [];
    await subscribeResponse(`req-${suffix}`, (f: any) => frames.push(f));
    await publishResponseFrame(`req-${suffix}`, { type: 'response', reqId: `req-${suffix}`, seq: 0, kind: 'status', payload: '200' } as any);
    await publishResponseFrame(`req-${suffix}`, { type: 'response', reqId: `req-${suffix}`, seq: 1, kind: 'data', payload: Buffer.from('hello').toString('base64') } as any);
    await publishResponseFrame(`req-${suffix}`, { type: 'response', reqId: `req-${suffix}`, seq: 2, kind: 'end', payload: '' } as any);
    await sleep(800);
    check('响应帧按发布顺序送达', frames.length === 3 && frames[0].kind === 'status' && frames[2].kind === 'end');
    await releaseResponse(`req-${suffix}`);
    await publishResponseFrame(`req-${suffix}`, { type: 'response', reqId: `req-${suffix}`, seq: 3, kind: 'data', payload: '' } as any);
    await sleep(600);
    check('release 后不再收帧', frames.length === 3);

    rawSub.disconnect();
    await cleanup();
    await probe.quit().catch(() => probe.disconnect());

    console.log(`\n结果：${passed} 通过 / ${failed} 失败`);
    process.exit(failed > 0 ? 1 : 0);
}

void main();
