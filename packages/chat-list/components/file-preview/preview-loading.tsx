import React, { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { WorkspaceSplitColumnHeader, workspaceSplitColumnTitleClass } from '../workspace-split-column-header';

// Pseudo progress: advances fast first, then slows down with random steps and
// asymptotically approaches (but never reaches) 100%, so a slow read never
// looks "done" while still downloading. The component unmounts when the real
// content arrives, which reads as completion.
const PROGRESS_CAP = 95;
const PROGRESS_TICK_MS = 250;

/**
 * Preview panel shell shown immediately on file click, while the content is
 * still being read. Shared by all file-preview platform variants.
 */
export default function PreviewLoading({ name, onClose }: { name: string; onClose?: () => void }) {
    const { t } = useTranslation(['base']);
    const [progress, setProgress] = useState(0);

    useEffect(() => {
        setProgress(0);
        const id = window.setInterval(() => {
            setProgress(p => {
                const remaining = PROGRESS_CAP - p;
                if (remaining <= 0) return PROGRESS_CAP;
                // Decaying random step: fast at first, crawling near the cap.
                return Math.min(PROGRESS_CAP, p + (Math.random() * 0.5 + 0.1) * remaining * 0.07 + 0.08);
            });
        }, PROGRESS_TICK_MS);
        return () => window.clearInterval(id);
    }, [name]);

    return (
        <div className="flex flex-col h-full overflow-hidden">
            <WorkspaceSplitColumnHeader>
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-primary" />
                <span className={workspaceSplitColumnTitleClass}>
                    {name}
                </span>
                <span className="text-xs text-gray-400 dark:text-muted-foreground shrink-0">
                    {t('common.loading', 'Loading…')}
                </span>
                {onClose && (
                    <button
                        onClick={onClose}
                        className="ml-auto p-1 rounded hover:bg-gray-200 dark:hover:bg-accent text-gray-400 hover:text-gray-600 dark:hover:text-foreground shrink-0"
                        title={t('common.close', 'Close')}
                    >
                        <X className="h-4 w-4" />
                    </button>
                )}
            </WorkspaceSplitColumnHeader>
            <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-2 bg-white dark:bg-card">
                <div className="relative h-1 w-2/3 max-w-md overflow-hidden rounded-full bg-gray-200 dark:bg-muted">
                    <div
                        className="absolute inset-y-0 left-0 rounded-full bg-primary/60"
                        style={{ width: `${progress}%`, transition: `width ${PROGRESS_TICK_MS}ms linear` }}
                    />
                </div>
                <span className="text-[10px] tabular-nums text-gray-400 dark:text-muted-foreground">
                    {Math.floor(progress)}%
                </span>
            </div>
        </div>
    );
}
