import { useEffect, useState } from 'react';
import api from '@api/index';
import { ITool } from 'chat-list/types/plugin';

export interface IEnabledTool {
    name: string;
    displayName?: string;
    description?: string;
    type?: string;
}

/**
 * Loads the admin-managed enabled tools for a doc type from the server and
 * merges them with the locally registered tools:
 *  - only tools enabled on the server (per type + 'common') are shown;
 *  - local tool definitions (func/parameters) are kept when they exist;
 *  - server-only tools get a lightweight placeholder entry.
 * Falls back to ALL local tools when the request fails or returns nothing,
 * so the UI never breaks because of a backend hiccup.
 */
export default function useEnabledTools(docType: string, localTools: ITool[]): {
    tools: IEnabledTool[];
    loading: boolean;
    reload: () => void;
} {
    const [tools, setTools] = useState<IEnabledTool[]>(
        localTools.map((t) => ({ name: t.name, displayName: t.displayName, description: t.description }))
    );
    const [loading, setLoading] = useState(true);
    const [tick, setTick] = useState(0);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            setLoading(true);
            try {
                const detail = await api.getToolsDetail({ type: docType });
                let list: IEnabledTool[] = Array.isArray(detail) ? detail : [];
                if (!list || list.length === 0) {
                    // Fallback: try the plain-name endpoint, then local tools.
                    const names = await api.getTools({ type: docType });
                    if (Array.isArray(names) && names.length > 0) {
                        list = names.map((name: string) => ({ name }));
                    }
                }
                if (cancelled) return;
                if (list && list.length > 0) {
                    const merged = list.map((srv) => {
                        const local = localTools.find((t) => t.name === srv.name);
                        return {
                            name: srv.name,
                            displayName: srv.displayName || (local?.displayName ?? srv.name),
                            description: srv.description || local?.description || '',
                            type: srv.type,
                        };
                    });
                    setTools(merged);
                } else {
                    // Server returned nothing usable -> keep local tools.
                    setTools(localTools.map((t) => ({
                        name: t.name,
                        displayName: t.displayName,
                        description: t.description,
                    })));
                }
            } catch (e) {
                console.warn('[useEnabledTools] failed to load enabled tools, fallback to local tools:', e);
                if (!cancelled) {
                    setTools(localTools.map((t) => ({
                        name: t.name,
                        displayName: t.displayName,
                        description: t.description,
                    })));
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        load();
        return () => {
            cancelled = true;
        };
    }, [docType, tick]);

    const reload = () => setTick((t) => t + 1);
    return { tools, loading, reload };
}
