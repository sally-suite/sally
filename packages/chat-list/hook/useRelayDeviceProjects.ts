import { useCallback, useState } from 'react';
import {
    listRelayDevices,
    relayExecJson,
    tagDesktopProjects,
    ensureDesktopDefaultProject,
    RelayDevice,
} from 'chat-list/service/relay-scope';
import { IProject } from 'chat-list/types/api/user';

/**
 * 「我的电脑」共享数据 hook：设备列表 + 每设备项目缓存（经 relay 中继拉取）。
 *
 * 左侧设备列表（relay-device-list）与 composer 顶部的 Desktop 下拉共用，
 * 避免两处重复实现拉取/打标逻辑。轮询、展开折叠等展示策略由调用方自行组合。
 */
export function useRelayDeviceProjects() {
    const [devices, setDevices] = useState<RelayDevice[]>([]);
    const [loadingDevices, setLoadingDevices] = useState(false);
    const [deviceProjects, setDeviceProjects] = useState<Record<string, IProject[]>>({});
    const [loadingProjects, setLoadingProjects] = useState<Record<string, boolean>>({});

    /** 拉取某台设备的项目列表并打标为 desktop 项目（缓存进 hook 状态） */
    const loadDeviceProjects = useCallback(async (device: RelayDevice) => {
        setLoadingProjects((prev) => ({ ...prev, [device.deviceId]: true }));
        try {
            const rows = await relayExecJson<IProject[]>(
                device.deviceId, 'POST', '/api/project/get_projects');
            // 默认项目行由桌面端读时合成；旧版桌面端没有，这里幂等补一行
            //（列表本身已含 id=0 时原样返回，不会重复）。
            const list = await ensureDesktopDefaultProject(tagDesktopProjects(rows || [], device), device);
            setDeviceProjects((prev) => ({
                ...prev,
                [device.deviceId]: list,
            }));
        } catch (e) {
            console.warn('failed to load device projects', e);
            setDeviceProjects((prev) => ({ ...prev, [device.deviceId]: [] }));
        } finally {
            setLoadingProjects((prev) => ({ ...prev, [device.deviceId]: false }));
        }
    }, []);

    /** 刷新设备列表（含在线状态），返回最新列表供调用方做增量处理 */
    const refreshDevices = useCallback(async (): Promise<RelayDevice[]> => {
        setLoadingDevices(true);
        try {
            const list = await listRelayDevices();
            setDevices(list);
            return list;
        } finally {
            setLoadingDevices(false);
        }
    }, []);

    return {
        devices,
        setDevices,
        loadingDevices,
        deviceProjects,
        setDeviceProjects,
        loadingProjects,
        refreshDevices,
        loadDeviceProjects,
    };
}
