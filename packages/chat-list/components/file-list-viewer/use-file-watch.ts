import { useEffect, useRef } from 'react';
import { getProjectFileService } from 'chat-list/service/file';
import { getScopedApiOrigin } from 'chat-list/config/site-scoped';
import { getActiveBackendScope } from 'chat-list/service/backend-scope';

interface UseFileWatchOptions {
    /** Project id passed to /api/file/watch; must belong to the active backend */
    projectId?: number | string;
    /** false = do not subscribe at all (platform decision, e.g. relay desktop projects) */
    enabled?: boolean;
    /** Debounced callback fired when the watched project tree changes */
    onRefresh: () => void;
}

const REFRESH_DEBOUNCE_MS = 300;

/**
 * Platform-agnostic project file watcher shared by the desk/enter
 * file-list-viewer variants. Subscribes to the active backend's
 * `/api/file/watch` SSE endpoint and fires `onRefresh` (debounced) on change.
 *
 * The EventSource origin comes from `getScopedApiOrigin()`: the enterprise
 * server when a remote scope is active (desk build viewing an enterprise
 * project), same-origin otherwise (enterprise web standalone — the
 * window.SERVER_URL fallback matches the previous SHEET_CHAT_SITE behavior).
 * EventSource cannot set the Authorization header and the JWT lives in
 * localStorage (not cookies), so the token is passed as a query parameter.
 *
 * Whether to watch at all is a platform decision made by each variant via
 * `enabled`: desk watches local projects (enterprise projects are rendered
 * through the enter variant, which watches them there); the enter variant
 * watches enterprise projects but must skip relay desktop projects whose
 * plain numeric id would collide with enterprise API ids.
 */
export function useFileWatch({ projectId, enabled = true, onRefresh }: UseFileWatchOptions) {
    const refreshTimerRef = useRef<number | null>(null);
    // Keep the latest callback without re-subscribing on identity changes.
    const onRefreshRef = useRef(onRefresh);
    onRefreshRef.current = onRefresh;

    useEffect(() => {
        if (!enabled || typeof projectId === 'undefined') return;

        let source: EventSource | null = null;
        let disposed = false;

        const scheduleRefresh = () => {
            if (refreshTimerRef.current) {
                window.clearTimeout(refreshTimerRef.current);
            }
            refreshTimerRef.current = window.setTimeout(() => {
                refreshTimerRef.current = null;
                onRefreshRef.current();
            }, REFRESH_DEBOUNCE_MS);
        };

        const handleChange = async (e: MessageEvent) => {
            scheduleRefresh();
            // Notify preview to refresh when the current previewed file changes.
            // The watcher also fires on deletion (rename/unlink events); skip
            // deleted files so consumers don't re-read a nonexistent file.
            try {
                const data = JSON.parse(e.data);
                if (data.path) {
                    const service = getProjectFileService();
                    if (!service || await service.exists(data.path)) {
                        window.dispatchEvent(new CustomEvent('file_watcher_change', {
                            detail: { path: data.path },
                        }));
                    }
                }
            } catch { /* ignore parse errors */ }
        };

        (async () => {
            const scope = getActiveBackendScope();
            const token = await scope.getToken();
            if (disposed) return;
            const origin = getScopedApiOrigin();
            const watchUrl = `${origin}/api/file/watch?projectId=${encodeURIComponent(String(projectId))}${token ? `&token=${encodeURIComponent(token)}` : ''}`;
            source = new EventSource(watchUrl);

            source.addEventListener('change', handleChange);
            source.onerror = (error) => {
                console.warn('Project file watcher disconnected:', error);
            };
        })();

        return () => {
            disposed = true;
            source?.removeEventListener('change', handleChange);
            source?.close();
            if (refreshTimerRef.current) {
                window.clearTimeout(refreshTimerRef.current);
                refreshTimerRef.current = null;
            }
        };
    }, [projectId, enabled]);
}
