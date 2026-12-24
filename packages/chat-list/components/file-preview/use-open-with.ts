import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import type { PreviewToolbarIcon } from './preview-toolbar-types';
import api from '@api/index';
import { getOfvLucideActionIcon } from './lucide-to-ofv';
import type { PreviewFile } from './types';
import { openOpenWithMenu } from './open-with-menu';

export interface OpenableApp {
    id: string;
    name: string;
    path: string;
    isDefault?: boolean;
    icon?: string;
}

const blobToBase64 = async (blob: Blob): Promise<string> => {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode.apply(
            null,
            Array.from(bytes.subarray(i, i + chunkSize)) as unknown as number[],
        );
    }
    return btoa(binary);
};

interface OpenWithStore {
    apps: OpenableApp[];
    defaultApp: OpenableApp | null;
    error: string | null;
    loaded: boolean;
    listeners: Set<() => void>;
}

export interface UseOpenWithAppsArgs {
    projectId: number | undefined;
    isRemoteProject: boolean;
    hasPath: boolean;
    previewFilePath: string;
    file: File | PreviewFile;
    normalizedFile: File | null;
    theme: 'dark' | 'light';
}

/** Open-with-local-app: prefetch app list, default icon, Filumo toolbar mount. */
export function useOpenWithApps(args: UseOpenWithAppsArgs) {
    const { projectId, isRemoteProject, hasPath, previewFilePath, file, normalizedFile, theme } = args;
    const tempPathRef = useRef<string | null>(null);
    const storeRef = useRef<OpenWithStore>({
        apps: [],
        defaultApp: null,
        error: null,
        loaded: false,
        listeners: new Set(),
    });

    const appsInflightRef = useRef<Map<string, Promise<{ apps: OpenableApp[]; tempPath?: string; error: string | null }>>>(new Map());

    const fetchOpenableApps = useCallback(async (): Promise<{ apps: OpenableApp[]; tempPath?: string; error: string | null }> => {
        if (projectId === undefined || projectId === null) {
            return { apps: [], error: 'No active project' };
        }
        const inflightKey = hasPath
            ? `path:${projectId}:${previewFilePath.split('?')[0]}`
            : `blob:${projectId}:${(normalizedFile || (file as File))?.name || ''}`;
        const inflight = appsInflightRef.current.get(inflightKey);
        if (inflight) return inflight;

        const task = (async (): Promise<{ apps: OpenableApp[]; tempPath?: string; error: string | null }> => {
        try {
            let res: any;
            if (hasPath) {
                res = await api.fileApps({ projectId, filePath: previewFilePath });
            } else {
                const source = (normalizedFile || (file as File)) as File;
                if (!source || typeof source.arrayBuffer !== 'function') {
                    return { apps: [], error: null };
                }
                const contentBase64 = await blobToBase64(source);
                res = await api.fileApps({ projectId, fileName: source.name, contentBase64 });
            }
            if (res && Array.isArray(res.apps)) {
                const seen = new Set<string>();
                const apps: OpenableApp[] = res.apps.filter((app: any) => {
                    const key = String(app?.name || '').toLowerCase();
                    if (!key || seen.has(key)) return false;
                    seen.add(key);
                    return true;
                });
                return { apps, tempPath: res?.tempPath, error: null };
            }
            return { apps: [], error: null };
        } catch (err) {
            console.error('[useOpenWithApps] failed to list openable apps:', err);
            return { apps: [], error: String((err as any)?.message || err || 'Failed to list apps') };
        }
        })().finally(() => {
            appsInflightRef.current.delete(inflightKey);
        });
        appsInflightRef.current.set(inflightKey, task);
        return task;
    }, [projectId, hasPath, previewFilePath, normalizedFile, file]);

    const handleOpenWith = useCallback(async (app: { id: string }) => {
        if (projectId === undefined || projectId === null) return;
        try {
            await api.fileOpenWith({
                projectId,
                filePath: hasPath ? previewFilePath : undefined,
                tempPath: hasPath ? undefined : (tempPathRef.current || undefined),
                appId: app.id || undefined,
            });
        } catch (err) {
            console.error('[useOpenWithApps] failed to open file with app:', err);
        }
    }, [projectId, hasPath, previewFilePath]);

    const appsListKey = hasPath
        ? `${projectId}:${previewFilePath.split('?')[0]}`
        : `blob:${(normalizedFile || (file as File))?.name || ''}`;

    useEffect(() => {
        const store = storeRef.current;
        store.apps = [];
        store.defaultApp = null;
        store.error = null;
        store.loaded = false;
        store.listeners.forEach((fn) => fn());
        if (isRemoteProject) return;
        if (!hasPath && !normalizedFile) return;
        let cancelled = false;
        void (async () => {
            const res = await fetchOpenableApps();
            if (cancelled) return;
            if (res.tempPath) tempPathRef.current = res.tempPath;
            store.apps = res.apps;
            store.defaultApp = res.apps.find((a) => a.isDefault) || null;
            store.error = res.error;
            store.loaded = true;
            store.listeners.forEach((fn) => fn());
        })();
        return () => { cancelled = true; };
    }, [fetchOpenableApps, isRemoteProject, hasPath, normalizedFile, appsListKey]);

    const handleOpenDefault = useCallback(() => {
        void handleOpenWith({ id: '' });
    }, [handleOpenWith]);

    const showOpenWithMenu = useCallback(async () => {
        const store = storeRef.current;
        let others: OpenableApp[];
        let error: string | null;
        if (store.loaded) {
            others = store.apps.filter((a) => !a.isDefault);
            error = store.error;
        } else {
            const res = await fetchOpenableApps();
            if (res.tempPath) tempPathRef.current = res.tempPath;
            store.apps = res.apps;
            store.defaultApp = res.apps.find((a) => a.isDefault) || null;
            store.error = res.error;
            store.loaded = true;
            others = res.apps.filter((a) => !a.isDefault);
            error = res.error;
        }
        openOpenWithMenu({
            apps: others,
            error,
            theme,
            onPick: (app) => { void handleOpenWith(app); },
        });
    }, [fetchOpenableApps, handleOpenWith, theme]);

    const openWithIcon: PreviewToolbarIcon = useMemo(() => ({
        mount(container) {
            container.style.width = 'auto';
            container.style.height = '24px';
            container.style.flexShrink = '0';
            container.style.pointerEvents = 'auto';
            const button = container.closest('button');
            if (button) {
                button.style.width = 'auto';
                button.style.minWidth = '0';
                button.style.flexShrink = '0';
                button.style.height = '24px';
                button.style.minHeight = '0';
                button.style.padding = '0';
            }
            const wrap = document.createElement('span');
            wrap.style.cssText =
                'display:inline-flex;align-items:center;justify-content:center;height:24px;flex-shrink:0;';
            const iconZone = document.createElement('span');
            iconZone.style.cssText =
                'display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;flex-shrink:0;min-width:24px;cursor:pointer;' +
                'border-right:1px solid rgba(128,128,128,.4);box-sizing:border-box;';
            const arrowZone = document.createElement('span');
            arrowZone.style.cssText =
                'display:inline-flex;align-items:center;justify-content:center;width:16px;height:24px;flex-shrink:0;min-width:16px;cursor:pointer;';
            const chevron = getOfvLucideActionIcon('openwith-arrow');
            chevron.style.width = '16px';
            chevron.style.height = '16px';
            arrowZone.append(chevron);
            wrap.append(iconZone, arrowZone);

            const stopEvent = (e: Event) => { e.stopPropagation(); };
            for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup'] as const) {
                iconZone.addEventListener(type, stopEvent);
                arrowZone.addEventListener(type, stopEvent);
            }
            iconZone.addEventListener('click', (e) => {
                e.stopPropagation();
                e.preventDefault();
                handleOpenDefault();
            });
            arrowZone.addEventListener('click', (e) => {
                e.stopPropagation();
                e.preventDefault();
                void showOpenWithMenu();
            });

            const render = () => {
                iconZone.innerHTML = '';
                const store = storeRef.current;
                const icon = store.defaultApp?.icon;
                if (icon) {
                    const img = document.createElement('img');
                    img.src = icon;
                    img.alt = '';
                    img.style.cssText = 'width:24px;height:24px;object-fit:contain;display:block;';
                    iconZone.append(img);
                } else if (store.loaded) {
                    const fallbackIcon = getOfvLucideActionIcon('openwith');
                    fallbackIcon.style.width = '16px';
                    fallbackIcon.style.height = '16px';
                    iconZone.append(fallbackIcon);
                }
            };
            render();
            storeRef.current.listeners.add(render);
            container.append(wrap);
            return {
                dispose() {
                    storeRef.current.listeners.delete(render);
                    wrap.remove();
                    container.style.width = '';
                    container.style.height = '';
                    container.style.pointerEvents = '';
                    if (button) {
                        button.style.width = '';
                        button.style.minWidth = '';
                        button.style.flexShrink = '';
                        button.style.height = '';
                        button.style.minHeight = '';
                        button.style.padding = '';
                    }
                },
            };
        },
    }), [handleOpenDefault, showOpenWithMenu]);

    return { openWithIcon, handleOpenDefault, showOpenWithMenu };
}
