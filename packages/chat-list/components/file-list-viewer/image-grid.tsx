import React, { useEffect, useMemo, useState } from 'react';
import { Check, ImageOff, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from 'chat-list/lib/utils';
import { FileEntry } from 'chat-list/service/file';
import { getImagePreviewUrl } from './image-preview';

interface ImageGridProps {
    /** Flat recursive image file list (already filtered by the caller) */
    items: FileEntry[];
    selectedFiles: Set<string>;
    onToggle: (path: string) => void;
}

/** Directory path of a project-relative file path; '/' for project root. */
function parentDir(path: string): string {
    const p = path.replace(/^\/+/, '');
    const idx = p.lastIndexOf('/');
    return idx >= 0 ? (p.slice(0, idx) || '/') : '/';
}

function GridCell({
    entry,
    selected,
    onToggle,
}: {
    entry: FileEntry;
    selected: boolean;
    onToggle: (path: string) => void;
}) {
    const [url, setUrl] = useState<string | null>(null);
    const [status, setStatus] = useState<'loading' | 'ok' | 'error'>('loading');

    useEffect(() => {
        let cancelled = false;
        setStatus('loading');
        setUrl(null);
        getImagePreviewUrl(entry.path).then((u) => {
            if (cancelled) return;
            if (u) {
                setUrl(u);
                setStatus('ok');
            } else {
                setStatus('error');
            }
        });
        return () => {
            cancelled = true;
        };
    }, [entry.path]);

    return (
        <button
            type="button"
            title={entry.path}
            onClick={() => onToggle(entry.path)}
            className={cn(
                'group relative rounded-lg overflow-hidden border bg-white dark:bg-card text-left transition-colors',
                selected
                    ? 'border-primary ring-2 ring-primary/40'
                    : 'border-gray-200 dark:border-border hover:border-primary/60'
            )}
        >
            <div className="aspect-square w-full flex items-center justify-center bg-gray-50 dark:bg-secondary">
                {status === 'loading' && <Loader2 className="h-4 w-4 text-gray-400 dark:text-muted-foreground animate-spin" />}
                {status === 'error' && <ImageOff className="h-4 w-4 text-gray-400 dark:text-muted-foreground" />}
                {status === 'ok' && url && (
                    <img
                        src={url}
                        alt={entry.name}
                        className="w-full h-full object-contain"
                        draggable={false}
                    />
                )}
            </div>
            {selected && (
                <span className="absolute top-1 right-1 h-4 w-4 rounded-full bg-primary text-white flex items-center justify-center shadow">
                    <Check className="h-3 w-3 stroke-[3]" />
                </span>
            )}
            <span className="block px-1.5 py-1 text-[10px] text-gray-500 dark:text-muted-foreground truncate">
                {entry.name}
            </span>
        </button>
    );
}

/**
 * Thumbnail wall for image-only pick mode. Files are grouped by their parent
 * directory so users can locate images inside large projects; each group
 * shows a path header with an image count.
 */
export default function ImageGrid({ items, selectedFiles, onToggle }: ImageGridProps) {
    const { t } = useTranslation(['base']);

    const groups = useMemo(() => {
        const map = new Map<string, FileEntry[]>();
        for (const f of items) {
            const dir = parentDir(f.path);
            const list = map.get(dir);
            if (list) {
                list.push(f);
            } else {
                map.set(dir, [f]);
            }
        }
        return Array.from(map.entries())
            .sort(([a], [b]) => {
                if (a === '/') return -1;
                if (b === '/') return 1;
                return a.localeCompare(b);
            })
            .map(([dir, files]) => ({
                dir,
                files: [...files].sort((a, b) => a.name.localeCompare(b.name)),
            }));
    }, [items]);

    if (groups.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-16 text-center px-3 dark:bg-card">
                <ImageOff className="h-10 w-10 text-gray-300 dark:text-muted-foreground mb-2" />
                <span className="text-sm text-gray-500 dark:text-muted-foreground font-medium">
                    {t('common.no_matching_files', 'No matching files')}
                </span>
            </div>
        );
    }

    return (
        <div className="px-3 pb-3">
            {groups.map((g) => (
                <div key={g.dir} className="mb-4">
                    <div className="flex items-center gap-1.5 mb-1.5">
                        <span className="text-[10px] font-semibold text-gray-400 dark:text-muted-foreground uppercase tracking-wider truncate" title={g.dir === '/' ? '/' : `/${g.dir}`}>
                            {g.dir === '/' ? '/' : `/${g.dir}`}
                        </span>
                        <span className="text-[10px] text-gray-400 dark:text-muted-foreground flex-shrink-0">
                            ({g.files.length})
                        </span>
                    </div>
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2">
                        {g.files.map((f) => (
                            <GridCell
                                key={f.path}
                                entry={f}
                                selected={selectedFiles.has(f.path)}
                                onToggle={onToggle}
                            />
                        ))}
                    </div>
                </div>
            ))}
        </div>
    );
}
