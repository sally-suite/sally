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
 * - 周期性 reconcile：企业源增减 / 凭证刷新时自动对齐隧道集合。
 */

const IDENTITY_FILE = path.join(os.homedir(), '.Sally', 'relay-device.json');
const RECONCILE_INTERVAL_MS = 15_000;

/** 默认设备名：机器名（macOS hostname 带 .local 后缀，去掉更简洁） */
function defaultDeviceName(): string {
    return os.hostname().replace(/\.local\.?$/i, '') || 'My Desktop';
}

interface RelayIdentityFile extends DeviceIdentity {
    savedAt?: number;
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
        };
    }

    async setEnabled(enabled: boolean): Promise<RelayManagerStatus> {
        await this.init();
        this.identity.enabled = !!enabled;
        await this.persist();
        await this.reconcile();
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

    /** 对齐隧道集合与当前已连接的企业源（可强制重建全部连接） */
    async reconcile(force = false): Promise<void> {
        if (this.reconciling) return;
        this.reconciling = true;
        try {
            await this.init();
            let sources = [] as Awaited<ReturnType<typeof listActiveEnterpriseSources>>;
            if (this.identity.enabled) {
                try {
                    sources = await listActiveEnterpriseSources();
                } catch (err: any) {
                    console.error(`[relay] failed to list enterprise sources: ${err?.message || err}`);
                }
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
        void this.reconcile();
        this.timer = setInterval(() => void this.reconcile(), RECONCILE_INTERVAL_MS);
        this.timer.unref();
    }

    stop(): void {
        if (this.timer) { clearInterval(this.timer); this.timer = null; }
        for (const tunnel of this.tunnels.values()) tunnel.stop();
        this.tunnels.clear();
    }
}

// desk server 单进程单例
export const relayTunnelManager = new RelayTunnelManager();
