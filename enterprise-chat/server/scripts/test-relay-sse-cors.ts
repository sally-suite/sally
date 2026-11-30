/**
 * 中继流式响应 CORS 头回归测试（docs/移动端应用技术方案.md 14.2 B 类 · SSE 修复）
 *
 * 背景：桌面端流式路由（`agent-loop` 的 SSE）在 `reply.raw.writeHead` 里硬编码
 * `Access-Control-Allow-Origin: *`，经 undici 读回 header 帧后是**全小写**键；企业服
 * `buildCorsHeaders` 注入的是**驼峰**键。两者在 JS 对象里是不同键，展开合并不去重，
 * 于是网关 `writeHead` 发出两个 `Access-Control-Allow-Origin`，浏览器判定 CORS 违规
 * 直接掐断连接——表现为手机端「我的电脑」项目发消息 `TypeError: Failed to fetch`。
 *
 * 本脚本不依赖真实桌面端：用「假设备隧道」（真 WS 协议 + 真注册/授权流程）复现设备端
 * 产 CORS 头的场景，断言网关还原出的响应头只有一个 ACAO，且 SSE 帧序与内容完整。
 *
 * 运行：npm run test:relay:sse-cors
 * 依赖：本机 PostgreSQL（复用 .env，与 dev 同源）；脚本自起自停一个临时企业服进程。
 */
import 'dotenv/config';
import { createHmac, randomUUID } from 'crypto';
import { spawn, ChildProcess } from 'child_process';
import net from 'net';
import path from 'path';
import WebSocket from 'ws';

const PORT = parseInt(process.env.TEST_RELAY_PORT || '3111', 10);
const HOST = '127.0.0.1';
/** 模拟手机端（Capacitor WebView）的 Origin：与网关不同源，才会触发 CORS 头注入 */
const CALLER_ORIGIN = 'capacitor://localhost';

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

/** HS256 自签企业 JWT（与 @fastify/jwt 默认编码一致），payload 形状对齐 routes/auth.ts */
function signJwt(payload: Record<string, unknown>): string {
    const secret = String(process.env.JWT_SECRET || '');
    if (!secret) throw new Error('JWT_SECRET 未配置，无法自签测试 token');
    const b64 = (obj: object) => Buffer.from(JSON.stringify(obj), 'utf-8').toString('base64url');
    const head = b64({ alg: 'HS256', typ: 'JWT' });
    const body = b64({ ...payload, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600 });
    const sig = createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url');
    return `${head}.${body}.${sig}`;
}

function waitForPort(timeoutMs = 60_000): Promise<void> {
    return new Promise((resolve, reject) => {
        const deadline = Date.now() + timeoutMs;
        const attempt = () => {
            const sock = net.connect(PORT, HOST, () => { sock.destroy(); resolve(); });
            sock.on('error', () => {
                sock.destroy();
                if (Date.now() > deadline) reject(new Error('企业服临时实例启动超时'));
                else setTimeout(attempt, 300);
            });
        };
        attempt();
    });
}

/** 原始 socket 发起 exec：fetch/undici 会把重复同名头合并，读不到「有几个头」，必须裸连 */
interface RawResult {
    statusLine: string;
    headerCount: Record<string, number>;
    headerValues: Record<string, string[]>;
    body: string;
    closed: boolean;
}
function rawExec(token: string, deviceId: string, method: string, reqPath: string, waitMs: number): Promise<RawResult> {
    return new Promise((resolve) => {
        const envelope = JSON.stringify({ reqId: randomUUID(), method, path: reqPath, headers: {} });
        const sock = net.connect(PORT, HOST, () => {
            sock.write(
                `POST /api/relay/device/${deviceId}/exec HTTP/1.1\r\n` +
                `Host: ${HOST}:${PORT}\r\nOrigin: ${CALLER_ORIGIN}\r\n` +
                `Authorization: Bearer ${token}\r\nContent-Type: application/json\r\n` +
                `Accept: text/event-stream\r\nConnection: close\r\n` +
                `Content-Length: ${Buffer.byteLength(envelope)}\r\n\r\n${envelope}`,
            );
        });
        let buf = '';
        let headRaw = '';
        let splitAt = -1;
        let closed = false;
        const finish = () => {
            try { sock.destroy(); } catch { /* ignore */ }
            const head = splitAt >= 0 ? headRaw : buf;
            const body = splitAt >= 0 ? buf.slice(splitAt + 4) : '';
            const headerCount: Record<string, number> = {};
            const headerValues: Record<string, string[]> = {};
            for (const line of head.split('\r\n').slice(1)) {
                const i = line.indexOf(':');
                if (i < 0) continue;
                const k = line.slice(0, i).trim().toLowerCase();
                headerCount[k] = (headerCount[k] || 0) + 1;
                (headerValues[k] = headerValues[k] || []).push(line.slice(i + 1).trim());
            }
            resolve({
                statusLine: head.split('\r\n')[0] || '',
                headerCount,
                headerValues,
                body,
                closed,
            });
        };
        sock.on('data', (d) => {
            buf += d.toString('utf-8');
            if (splitAt < 0) {
                headRaw += d.toString('latin1');
                const i = buf.indexOf('\r\n\r\n');
                if (i >= 0) { splitAt = i; headRaw = buf.slice(0, i); }
            }
        });
        sock.on('close', () => { closed = true; finish(); });
        sock.on('error', () => finish());
        setTimeout(finish, waitMs);
    });
}

/** 设备端 header 帧：键名一律小写，与 undici `resp.headers.forEach` 的实际产出一致 */
function headerFrame(headers: Record<string, string>): string {
    return Buffer.from(JSON.stringify(headers), 'utf-8').toString('base64');
}
const b64 = (s: string) => Buffer.from(s, 'utf-8').toString('base64');

/** 假设备隧道：连上 /relay 完成注册，收到 request 帧后按脚本回帧 */
function openTunnel(token: string, deviceId: string, onFrame: (frame: any, ws: WebSocket) => void): Promise<WebSocket> {
    return new Promise((resolve, reject) => {
        const url = `ws://${HOST}:${PORT}/relay?token=${encodeURIComponent(token)}`
            + `&deviceId=${encodeURIComponent(deviceId)}&deviceName=${encodeURIComponent('SSE 回归探针')}&platform=test`;
        const ws = new WebSocket(url);
        ws.on('open', () => resolve(ws));
        ws.on('error', (err) => reject(err));
        ws.on('message', (raw) => {
            let frame: any;
            try { frame = JSON.parse(String(raw)); } catch { return; }
            if (frame?.type === 'request') onFrame(frame, ws);
        });
    });
}

function send(ws: WebSocket, reqId: string, seq: number, kind: string, payload?: string) {
    ws.send(JSON.stringify({ type: 'response', reqId, seq, kind, payload }));
}

/**
 * WS 'open' 早于服务端注册落库（handleConnection 含异步 DB 写），
 * 轮询设备列表直到该设备在线，否则首个 exec 会撞上 DEVICE_OFFLINE。
 */
async function waitDeviceOnline(token: string, deviceId: string, timeoutMs = 15_000): Promise<boolean> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        try {
            const res = await fetch(`http://${HOST}:${PORT}/api/relay/devices`, {
                headers: { authorization: `Bearer ${token}` },
            });
            const json: any = await res.json();
            if ((json?.data || []).some((d: any) => d.deviceId === deviceId && d.online)) return true;
        } catch { /* 尚未就绪 */ }
        await sleep(200);
    }
    return false;
}

async function main() {
    const serverDir = path.resolve(__dirname, '..');
    const child: ChildProcess = spawn(
        process.execPath,
        ['-r', 'dotenv/config', '--import', 'tsx', 'src/app.ts'],
        { cwd: serverDir, env: { ...process.env, PORT: String(PORT), NODE_ENV: process.env.NODE_ENV || 'development' }, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let serverLog = '';
    child.stdout?.on('data', (d) => { serverLog += d.toString(); });
    child.stderr?.on('data', (d) => { serverLog += d.toString(); });

    const userId = `relay-sse-test-${Date.now()}`;
    const token = signJwt({ email: 'relay-sse@test.local', userId, version: 'basic', isAdmin: false });

    try {
        await waitForPort();
        console.log(`临时企业服已就绪 http://${HOST}:${PORT}`);

        // ── 用例 1：设备端自带 CORS 头（agent-loop SSE 的真实形态） ──
        console.log('== 用例 1：设备端响应含 access-control-allow-origin ==');
        const dev1 = `sse-probe-1-${Date.now()}`;
        const sseChunks = ['event: open\ndata: {"sessionId":"s1"}\n\n', 'event: agent_event\ndata: {"seq":1}\n\n', 'event: agent_event\ndata: {"seq":2}\n\nevent: done\ndata: {}\n\n'];
        const tunnel1 = await openTunnel(token, dev1, (frame, ws) => {
            send(ws, frame.reqId, 0, 'status', '200');
            send(ws, frame.reqId, 1, 'header', headerFrame({
                'content-type': 'text/event-stream',
                'cache-control': 'no-cache',
                'x-accel-buffering': 'no',
                'access-control-allow-origin': '*',
                'access-control-allow-credentials': 'true',
            }));
            void (async () => {
                for (const c of sseChunks) { await sleep(60); send(ws, frame.reqId, 2 + sseChunks.indexOf(c), 'data', b64(c)); }
                await sleep(60);
                send(ws, frame.reqId, 2 + sseChunks.length, 'end');
            })();
        });
        await waitDeviceOnline(token, dev1);
        const r1 = await rawExec(token, dev1, 'GET', '/api/agent-loop/events?sessionId=s1', 4000);
        check('HTTP 200', r1.statusLine.includes('200'), r1.statusLine);
        check('access-control-allow-origin 只有一个', r1.headerCount['access-control-allow-origin'] === 1,
            `实际 ${r1.headerCount['access-control-allow-origin'] ?? 0} 个：${JSON.stringify(r1.headerValues['access-control-allow-origin'])}`);
        check('唯一 ACAO 为调用方 Origin（网关单值注入）', r1.headerValues['access-control-allow-origin']?.[0] === CALLER_ORIGIN,
            String(r1.headerValues['access-control-allow-origin']));
        check('设备端 access-control-allow-credentials 被剔除', !r1.headerCount['access-control-allow-credentials']);
        check('响应头键名统一小写', Object.keys(r1.headerValues).every((k) => k === k.toLowerCase()));
        check('content-type 透传为 SSE', r1.headerValues['content-type']?.[0]?.includes('text/event-stream'),
            String(r1.headerValues['content-type']));
        check('SSE 帧内容按序完整到达', sseChunks.every((c) => r1.body.includes(c)) && r1.body.indexOf(sseChunks[0]) < r1.body.indexOf(sseChunks[2]),
            `body 长度 ${r1.body.length}`);
        check('end 帧后连接收尾', r1.closed);
        tunnel1.close();

        // ── 用例 2：设备端无 CORS 头（普通 JSON 响应形态） ──
        console.log('== 用例 2：设备端响应不含 CORS 头 ==');
        const dev2 = `sse-probe-2-${Date.now()}`;
        const tunnel2 = await openTunnel(token, dev2, (frame, ws) => {
            send(ws, frame.reqId, 0, 'status', '200');
            send(ws, frame.reqId, 1, 'header', headerFrame({ 'content-type': 'application/json' }));
            send(ws, frame.reqId, 2, 'data', b64(JSON.stringify({ code: 0, data: { ok: true } })));
            send(ws, frame.reqId, 3, 'end');
        });
        await waitDeviceOnline(token, dev2);
        const r2 = await rawExec(token, dev2, 'GET', '/api/history/get_all_sessions', 3000);
        check('仅网关注入的一个 ACAO', r2.headerCount['access-control-allow-origin'] === 1,
            `实际 ${r2.headerCount['access-control-allow-origin'] ?? 0} 个`);
        check('JSON body 完整', r2.body.includes('"ok":true'), r2.body.slice(0, 120));
        tunnel2.close();

        // ── 用例 3：流中途设备断连 → 连接必须收尾，不能永久挂起 ──
        console.log('== 用例 3：流式中途隧道断开 ==');
        const dev3 = `sse-probe-3-${Date.now()}`;
        const tunnel3 = await openTunnel(token, dev3, (frame, ws) => {
            send(ws, frame.reqId, 0, 'status', '200');
            send(ws, frame.reqId, 1, 'header', headerFrame({ 'content-type': 'text/event-stream', 'access-control-allow-origin': '*' }));
            send(ws, frame.reqId, 2, 'data', b64('event: open\n\n'));
            setTimeout(() => { try { ws.close(); } catch { /* ignore */ } }, 200);
        });
        await waitDeviceOnline(token, dev3);
        const r3 = await rawExec(token, dev3, 'GET', '/api/agent-loop/events?sessionId=s3', 4000);
        check('隧道断开后调用方连接被收尾（无悬挂）', r3.closed, '等待 4s 连接仍未关闭');
        check('已送达的帧保留', r3.body.includes('event: open'));

        // ── 用例 4：设备离线 → 标准错误 JSON（不应出现半截 SSE 头） ──
        console.log('== 用例 4：设备未注册（离线） ==');
        const r4 = await rawExec(token, `never-${Date.now()}`, 'GET', '/api/agent-loop/events?sessionId=x', 3000);
        check('返回 409/404 且为 JSON', /HTTP\/1\.1 (409|404)/.test(r4.statusLine) && r4.body.includes('relayError'),
            `${r4.statusLine} | ${r4.body.slice(0, 80)}`);
    } catch (err: any) {
        failed++;
        console.error('❌ 脚本异常：', err?.message || err);
        console.error('--- 临时服务日志（末尾 2000 字符）---');
        console.error(serverLog.slice(-2000).replace(/Bearer\s+[A-Za-z0-9._-]+/g, 'Bearer <redacted>'));
    } finally {
        // 清理测试设备授权行，避免污染设备列表
        try {
            const { default: RelayDevice } = await import('../src/models/relay_devices');
            const { Op } = await import('sequelize');
            await RelayDevice.destroy({ where: { userId: { [Op.like]: 'relay-sse-test-%' } as any } });
        } catch (err: any) {
            console.warn('清理测试设备行失败（可忽略）：', err?.message);
        }
        try { child.kill('SIGKILL'); } catch { /* ignore */ }
        await sleep(200);
    }

    console.log(`\n结果：${passed} 通过 / ${failed} 失败`);
    process.exit(failed > 0 ? 1 : 0);
}

void main();
