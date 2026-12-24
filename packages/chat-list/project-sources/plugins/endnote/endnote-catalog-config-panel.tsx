import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, FolderOpen, Loader2, RefreshCw, XCircle } from 'lucide-react';
import { Button } from 'chat-list/components/ui/button';
import { Input } from 'chat-list/components/ui/input';
import { cn } from 'chat-list/lib/utils';
import type { SourceConfigPanelProps } from 'chat-list/project-sources/types';
import { endnoteGetConfig, endnotePing, endnoteSaveLink } from 'chat-list/service/endnote';

export type EndNoteInstanceConfig = {
    libraryReady?: boolean;
    libraryPath?: string;
};

export function isEndNoteInstanceConfigReady(config: unknown): boolean {
    if (!config || typeof config !== 'object') return false;
    return (config as EndNoteInstanceConfig).libraryReady === true;
}

async function pickEnlFile(): Promise<string | null> {
    const api = (window as { electronAPI?: { selectFile?: (opts: unknown) => Promise<string | null> } }).electronAPI;
    if (!api?.selectFile) return null;
    return api.selectFile({
        filters: [{ name: 'EndNote Library', extensions: ['enl'] }],
    });
}

export default function EndNoteCatalogConfigPanel(props: SourceConfigPanelProps) {
    const { project, config, onConfigChange } = props;
    const { t } = useTranslation(['base']);
    const projectId = project?.id ?? 0;

    const [loading, setLoading] = useState(true);
    const [libraryPath, setLibraryPath] = useState('');
    const [pinging, setPinging] = useState(false);
    const [pingResult, setPingResult] = useState<{ ok: boolean; message: string } | null>(null);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        void endnoteGetConfig(projectId)
            .then((res) => {
                if (cancelled) return;
                if (res.link?.library_path) {
                    setLibraryPath(res.link.library_path);
                    onConfigChange({
                        libraryReady: true,
                        libraryPath: res.link.library_path,
                    } satisfies EndNoteInstanceConfig);
                }
            })
            .catch(() => {})
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [projectId]);

    const markReady = useCallback((pathValue: string) => {
        onConfigChange({
            libraryReady: true,
            libraryPath: pathValue,
        } satisfies EndNoteInstanceConfig);
    }, [onConfigChange]);

    const handleBrowse = useCallback(async () => {
        const picked = await pickEnlFile();
        if (picked) setLibraryPath(picked);
    }, []);

    const handlePing = useCallback(async () => {
        if (!libraryPath.trim()) return;
        setPinging(true);
        setPingResult(null);
        try {
            const res = await endnotePing(libraryPath.trim());
            const message = res?.totalResults !== undefined
                ? `${t('desk.endnote_connection_ok', 'Library opened')} (${res.totalResults} ${t('desk.endnote_items_unit', 'references')})`
                : t('desk.endnote_connection_ok', 'Library opened');
            setPingResult({ ok: true, message });
            await endnoteSaveLink(projectId, libraryPath.trim());
            markReady(libraryPath.trim());
        } catch (e: unknown) {
            const err = e as { response?: { data?: { message?: string } }; message?: string };
            setPingResult({
                ok: false,
                message: err?.response?.data?.message || err?.message || t('desk.endnote_connection_failed', 'Could not open library. Close EndNote or check the .Data folder beside the .enl file.'),
            });
        } finally {
            setPinging(false);
        }
    }, [libraryPath, projectId, t, markReady]);

    if (loading) {
        return (
            <div className="flex items-center justify-center py-8 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
                <span className="text-sm">{t('common.loading', 'Loading...')}</span>
            </div>
        );
    }

    if (isEndNoteInstanceConfigReady(config)) {
        const typed = config as EndNoteInstanceConfig;
        return (
            <div className="space-y-3 px-1">
                <div className="flex items-start gap-2 text-sm text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-950/40 rounded-md px-3 py-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                    <div>
                        <p className="font-medium">{t('desk.endnote_library_ready', 'EndNote library linked')}</p>
                        {typed.libraryPath && (
                            <p className="text-[11px] text-muted-foreground mt-1 break-all">{typed.libraryPath}</p>
                        )}
                    </div>
                </div>
                <Button type="button" variant="outline" size="sm" className="h-8" onClick={() => onConfigChange({})}>
                    {t('desk.endnote_change_library', 'Change library')}
                </Button>
            </div>
        );
    }

    return (
        <div className="space-y-3 px-1">
            <p className="text-sm text-muted-foreground">
                {t('desk.endnote_setup_desc', 'Choose a local EndNote .enl file. Sally reads the catalog read-only; PDFs are copied into the project when you preview or add references.')}
            </p>
            <div className="space-y-1">
                <label className="text-xs text-muted-foreground block">{t('desk.endnote_library_path', 'Library file (.enl)')}</label>
                <div className="flex gap-2">
                    <Input
                        value={libraryPath}
                        onChange={(e) => setLibraryPath(e.target.value)}
                        placeholder="/path/to/MyLibrary.enl"
                        className="h-8 text-xs flex-1"
                    />
                    <Button type="button" variant="outline" size="sm" className="h-8 shrink-0" onClick={() => void handleBrowse()}>
                        <FolderOpen className="h-4 w-4" />
                    </Button>
                </div>
            </div>
            {pingResult && (
                <div
                    className={cn(
                        'flex items-start gap-1.5 text-xs px-2 py-1.5 rounded break-all',
                        pingResult.ok
                            ? 'text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-950/40'
                            : 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40',
                    )}
                >
                    {pingResult.ok
                        ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        : <XCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />}
                    <span>{pingResult.message}</span>
                </div>
            )}
            <Button
                type="button"
                variant="default"
                size="sm"
                className="h-8 w-full"
                disabled={pinging || !libraryPath.trim()}
                onClick={() => void handlePing()}
            >
                {pinging ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <RefreshCw className="h-4 w-4 mr-1.5" />}
                {t('desk.endnote_test_library', 'Test & link library')}
            </Button>
        </div>
    );
}