import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { randomUUID } from 'crypto';
import { RelayTunnel, TunnelInfo } from './tunnel-client';
import { listActiveEnterpriseSources } from '../service/sources';

/**
 * 隧道管理器（docs 第 6.2 节）：
 * - 设备身份（deviceId/deviceName/开关）持久化在 ~/.Sally/relay-device.json；
 * - 「允许移动端控制」默认关闭；开启后为每个已连接的企业源建立一条隧道；
 * - 周期性 reconcile：企业源增减 / 凭证刷新时自动对齐隧道集合；
 * - 隧道权仲裁：同一台机器上只允许一个 desk 进程持有隧道（见 acquireTunnelLock）。
 */

const IDENTITY_FILE = path.join(os.homedir(), '.Sally', 'relay-device.json');
/** 隧道锁文件：记录当前由哪个进程持有这台电脑的中继隧道 */
const LOCK_FILE = path.join(os.homedir(), '.Sally', 'relay-tunnel.lock');
const RECONCILE_INTERVAL_MS = 15_000;
/** 锁超过 4 个周期没续期即视为持有者已卡死/被 kill -9，可接管 */
const LOCK_STALE_MS = RECONCILE_INTERVAL_MS * 4;

/** 进程是否还活着（EPERM = 活着但无权限；ESRCH = 不存在） */
function isPidAlive(pid: number): boolean {
    try {
        process.kill(pid, 0);
        return true;
    } catch (err: any) {
        return err?.code !== 'ESRCH';
    }
}

/** 默认设备名：机器名（macOS hostname 带 .local 后缀，去掉更简洁） */
function defaultDeviceName(): string {
    return os.hostname().replace(/\.local\.?$/i, '') || 'My Desktop';
}

interface RelayIdentityFile extends DeviceIdentity {
    savedAt?: number;
}

/** 隧道锁文件内容 */
interface TunnelLockFile {
    pid: number;
    deviceId: string;
    /** 最近一次续期时间 */
    at: number;
}

/** 当前持有隧道权的另一个 desk 进程 */
export interface RelayHolderInfo {
    pid: number;
    since: number;
}

export interface DeviceIdentity {
    deviceId: string;
    deviceName: string;
    enabled: boolean;
}

export interface RelayManagerStatus {
    enabled: boolean;
    deviceId: string;
    deviceName: string;
    tunnels: TunnelInfo[];
    /** 本进程已让位：隧道由同机另一个 desk 进程持有（paused 时 tunnels 为空） */
    paused: boolean;
    holder: RelayHolderInfo | null;
}

class RelayTunnelManager {
    private identity: DeviceIdentity = {
        deviceId: '',
        deviceName: '',
        enabled: false,
    };
    private loaded = false;
    private tunnels = new Map<string, RelayTunnel>();
    private timer: NodeJS.Timeout | null = null;
    private reconciling = false;
    /** 非空 = 隧道锁被同机另一个 desk 进程持有，本进程已让位 */
    private holder: RelayHolderInfo | null = null;

    async init(): Promise<void> {
        if (this.loaded) return;
        this.loaded = true;
        try {
            const raw = await fs.readFile(IDENTITY_FILE, 'utf-8');
            const parsed = JSON.parse(raw) as RelayIdentityFile;
            if (parsed?.deviceId) {
                this.identity = {
                    deviceId: parsed.deviceId,
                    deviceName: parsed.deviceName || '',
                    enabled: !!parsed.enabled,
                };
            }
        } catch {
            /* 首次运行：文件不存在 */
        }
        if (!this.identity.deviceId) {
            this.identity.deviceId = randomUUID();
            this.identity.deviceName = defaultDeviceName();
            await this.persist();
        }
        if (!this.identity.deviceName) {
            this.identity.deviceName = defaultDeviceName();
            await this.persist();
        }
    }

    private async persist(): Promise<void> {
        try {
            await fs.mkdir(path.dirname(IDENTITY_FILE), { recursive: true });
            const payload: RelayIdentityFile = { ...this.identity, savedAt: Date.now() };
            await fs.writeFile(IDENTITY_FILE, JSON.stringify(payload, null, 2), 'utf-8');
        } catch (err: any) {
            console.error(`[relay] failed to persist identity: ${err?.message || err}`);
        }
    }

    /**
     * 隧道权仲裁：一台机器上的多个 desk 进程共用同一个 deviceId（身份文件是机器级
     * 单例），若同时建隧道，会在企业网关的同一隧道键上互相顶替。规则：
     * - 锁属于本进程 → 续期；
     * - 锁不存在 / 持有者进程已退出 / 超过 4 个周期没续期 → 接管；
     * - 否则让位（调用方停掉本进程的全部隧道）；
     * - takeOver=true（进程启动、开关、重命名等明确的用户动作）无条件接管，
     *   这样「刚启动/刚操作的那个实例」一定拿得到隧道权，旧实例下一轮自动让位。
     */
    private async acquireTunnelLock(takeOver: boolean): Promise<boolean> {
        const cur = await this.readLock();
        if (cur && cur.pid !== process.pid) {
            const stale = !isPidAlive(cur.pid) || Date.now() - cur.at > LOCK_STALE_MS;
            if (!takeOver && !stale) {
                this.holder = { pid: cur.pid, since: cur.at };
                return false;
            }
            console.warn(`[relay] taking over tunnels from desk pid ${cur.pid}`);
        }
        this.holder = null;
        await this.writeLock();
        return true;
    }

    private async readLock(): Promise<TunnelLockFile | null> {
        try {
            const parsed = JSON.parse(await fs.readFile(LOCK_FILE, 'utf-8')) as TunnelLockFile;
            if (parsed && typeof parsed.pid === 'number' && typeof parsed.at === 'number') return parsed;
        } catch { /* 首次运行 / 写入被打断 */ }
        return null;
    }

    private async writeLock(): Promise<void> {
        try {
            await fs.mkdir(path.dirname(LOCK_FILE), { recursive: true });
            const payload: TunnelLockFile = { pid: process.pid, deviceId: this.identity.deviceId, at: Date.now() };
            // 临时文件 + rename：并发的读方不会看到半截 JSON
            const tmp = `${LOCK_FILE}.${process.pid}.tmp`;
            await fs.writeFile(tmp, JSON.stringify(payload), 'utf-8');
            await fs.rename(tmp, LOCK_FILE);
        } catch (err: any) {
            console.error(`[relay] failed to write tunnel lock: ${err?.message || err}`);
        }
    }

    /** 停掉本进程的全部隧道（让位 / 关闭开关） */
    private stopAllTunnels(): void {
        if (this.tunnels.size === 0) return;
        for (const tunnel of this.tunnels.values()) tunnel.stop();
        this.tunnels.clear();
    }

    /** 回环执行面：本机 desk server 的 HTTP origin */
    private loopbackOrigin(): string {
        return `http://127.0.0.1:${process.env.PORT || '3002'}`;
    }

    async getStatus(): Promise<RelayManagerStatus> {
        await this.init();
        return {
            enabled: this.identity.enabled,
            deviceId: this.identity.deviceId,
            deviceName: this.identity.deviceName,
            tunnels: Array.from(this.tunnels.values()).map((t) => t.info()),
            paused: this.holder !== null,
            holder: this.holder,
        };
    }

    async setEnabled(enabled: boolean): Promise<RelayManagerStatus> {
        await this.init();
        this.identity.enabled = !!enabled;
        await this.persist();
        // 开启是明确的用户动作，接管隧道锁；关闭不必去抢别人正在用的隧道
        await this.reconcile(false, !!enabled);
        return this.getStatus();
    }

    async renameDevice(deviceName: string): Promise<RelayManagerStatus> {
        await this.init();
        this.identity.deviceName = deviceName.trim().slice(0, 100) || this.identity.deviceName;
        await this.persist();
        // 名称变更需要重连生效（注册参数在握手 query 里）
        await this.reconcile(true);
        return this.getStatus();
    }

    /**
     * 对齐隧道集合与当前已连接的企业源。
     * @param force   重建全部连接（设备名等握手参数变化时用）
     * @param takeOver 是否抢占隧道锁；默认跟随 force，即「有新动作的进程接管」
     */
    async reconcile(force = false, takeOver = force): Promise<void> {
        if (this.reconciling) return;
        this.reconciling = true;
        try {
            await this.init();
            if (!this.identity.enabled) {
                this.holder = null;
                this.stopAllTunnels();
                return;
            }
            if (!(await this.acquireTunnelLock(takeOver))) {
                // 让位：本进程不再持有这台电脑的中继隧道，必须全停。
                // 否则两个 desk 进程共用同一 deviceId，会在企业网关上按
                // 隧道键（deviceId:userId）互相顶替 → 4002 replaced → 2s 一轮
                // 重连风暴 → 请求命中正被替换的 socket（docs 14.2 A#11）。
                this.stopAllTunnels();
                return;
            }
            let sources = [] as Awaited<ReturnType<typeof listActiveEnterpriseSources>>;
            try {
                sources = await listActiveEnterpriseSources();
            } catch (err: any) {
                console.error(`[relay] failed to list enterprise sources: ${err?.message || err}`);
            }

            const wanted = new Set(sources.map((s) => s.id));
            // 移除：已停用/已登出的源、禁用开关后的全部隧道
            for (const [sourceId, tunnel] of Array.from(this.tunnels)) {
                if (!wanted.has(sourceId) || force) {
                    tunnel.stop();
                    this.tunnels.delete(sourceId);
                }
            }
            // 新增/更新：源凭证（token 刷新）变化时重建连接
            for (const source of sources) {
                const existing = this.tunnels.get(source.id);
                if (existing && !force && existing.info().baseUrl === source.baseUrl) {
                    continue;
                }
                if (existing) {
                    existing.stop();
                    this.tunnels.delete(source.id);
                }
                const tunnel = new RelayTunnel(source, { ...this.identity }, this.loopbackOrigin());
                this.tunnels.set(source.id, tunnel);
                tunnel.start();
            }
        } finally {
            this.reconciling = false;
        }
    }

    start(): void {
        // 进程启动即接管隧道锁：旧实例（含 dev 下没退干净的 tsx watch 进程）
        // 下一轮 reconcile 会看到锁易主并自动让位
        void this.reconcile(false, true);
        this.timer = setInterval(() => void this.reconcile(), RECONCILE_INTERVAL_MS);
        this.timer.unref();
    }

    stop(): void {
        if (this.timer) { clearInterval(this.timer); this.timer = null; }
        this.stopAllTunnels();
    }
}

// desk server 单进程单例
export const relayTunnelManager = new RelayTunnelManager();
