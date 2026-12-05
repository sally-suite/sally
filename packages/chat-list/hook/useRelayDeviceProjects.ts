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
 * Shared relay data for "My computer": device list plus per-device project cache
 * fetched via relay. Used by relay-device-list and the composer Desktop dropdown.
 */
export function useRelayDeviceProjects() {
    const [devices, setDevices] = useState<RelayDevice[]>([]);
    const [loadingDevices, setLoadingDevices] = useState(false);
    const [deviceProjects, setDeviceProjects] = useState<Record<string, IProject[]>>({});
    const [loadingProjects, setLoadingProjects] = useState<Record<string, boolean>>({});

    /** Fetch one device's project list, tag as desktop projects, and cache in hook state. */
    const loadDeviceProjects = useCallback(async (device: RelayDevice) => {
        setLoadingProjects((prev) => ({ ...prev, [device.deviceId]: true }));
        try {
            const rows = await relayExecJson<IProject[]>(
                device.deviceId, 'POST', '/api/project/get_projects');
            // Default row is synthesized on the desk; idempotently ensure one for older desk builds.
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

    /** Refresh device list (including online status); returns the latest list for callers. */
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