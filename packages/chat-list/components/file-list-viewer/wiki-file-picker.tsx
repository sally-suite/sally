import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileText, Loader2, Search } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import { getProjectFileService, FileEntry } from 'chat-list/service/file';
import { Button } from 'chat-list/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "chat-list/components/ui/dialog";
import { Input } from "chat-list/components/ui/input";

interface IWikiFilePickerProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Called with the selected file paths when user confirms */
    onConfirm: (paths: string[]) => void;
    /** Paths already indexed by the wiki (shown with an "Indexed" badge) */
    indexedFiles?: Set<string>;
    submitting?: boolean;
}

/**
 * Flat multi-select file list dialog used by the Wiki tab to pick project
 * files to ingest into the wiki. Shows full paths with a search box.
 */
export default function WikiFilePicker({ open, onOpenChange, onConfirm, indexedFiles, submitting }: IWikiFilePickerProps) {
    const { t } = useTranslation(['wiki', 'base']);
    const [files, setFiles] = useState<FileEntry[]>([]);
    const [loading, setLoading] = useState(false);
    const [search, setSearch] = useState('');
    const [selected, setSelected] = useState<Set<string>>(new Set());

    // Load project files each time the dialog opens
    useEffect(() => {
        if (!open) return;
        let disposed = false;
        setLoading(true);
        setSearch('');
        setSelected(new Set());
        (async () => {
            const service = getProjectFileService();
            if (!service) {
                setFiles([]);
                setLoading(false);
                return;
            }
            try {
                const list = await service.readDir('/', { recursive: true });
                if (!disposed) setFiles((list || []).filter(f => !f.isDirectory));
            } catch {
                if (!disposed) setFiles([]);
            } finally {
                if (!disposed) setLoading(false);
            }
        })();
        return () => { disposed = true; };
    }, [open]);

    const filtered = useMemo(() => {
        if (!search.trim()) return files;
        const q = search.trim().toLowerCase();
        return files.filter(f => f.path.toLowerCase().includes(q) || f.name.toLowerCase().includes(q));
    }, [files, search]);

    const toggle = (path: string) => {
        setSelected(prev => {
            const next = new Set(prev);
            if (next.has(path)) {
                next.delete(path);
            } else {
                next.add(path);
            }
            return next;
        });
    };

    const handleConfirm = () => {
        if (selected.size === 0) return;
        onConfirm(Array.from(selected));
        onOpenChange(false);
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[520px]">
                <DialogHeader>
                    <DialogTitle>{t('picker_title', 'Add Files to Wiki')}</DialogTitle>
                    <DialogDescription>
                        {t('picker_desc', 'Select project files to build into the wiki.')}
                    </DialogDescription>
                </DialogHeader>

                <div className="relative py-1">
                    <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
                    <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={t('picker_search_placeholder', 'Search files...')}
                        className="pl-8 h-8"
                    />
                </div>

                <div className="max-h-[320px] min-h-[160px] overflow-auto border rounded dark:border-slate-800">
                    {loading ? (
                        <div className="flex items-center justify-center py-10 text-gray-400">
                            <Loader2 className="h-4 w-4 animate-spin mr-2" />
                            <span className="text-xs">{t('common.loading', 'Loading...')}</span>
                        </div>
                    ) : filtered.length === 0 ? (
                        <div className="text-center py-10 text-xs text-gray-400 dark:text-slate-500">
                            {t('picker_no_files', 'No files found')}
                        </div>
                    ) : (
                        filtered.map(f => {
                            const isIndexed = indexedFiles?.has(f.path);
                            const isSelected = selected.has(f.path);
                            return (
                                <div
                                    key={f.path}
                                    className={cn(
                                        "flex items-center gap-2 px-2.5 py-1.5 cursor-pointer text-xs border-b border-gray-50 dark:border-slate-800/60 last:border-0",
                                        isSelected ? "bg-primary/5 dark:bg-primary/10" : "hover:bg-gray-50 dark:hover:bg-slate-800/50"
                                    )}
                                    onClick={() => toggle(f.path)}
                                >
                                    <input
                                        type="checkbox"
                                        checked={isSelected}
                                        onChange={() => toggle(f.path)}
                                        onClick={(e) => e.stopPropagation()}
                                        className="shrink-0"
                                    />
                                    <FileText className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                                    <span className="truncate text-gray-700 dark:text-slate-300" title={f.path}>{f.path}</span>
                                    {isIndexed && (
                                        <span className="ml-auto shrink-0 text-[10px] text-green-600 dark:text-green-500">
                                            {t('picker_indexed', 'Indexed')}
                                        </span>
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>

                <DialogFooter className="pt-2">
                    <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={submitting}>
                        {t('common.cancel', 'Cancel')}
                    </Button>
                    <Button
                        size="sm"
                        disabled={selected.size === 0 || submitting}
                        onClick={handleConfirm}
                    >
                        {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {t('picker_add_button', 'Add Files')} {selected.size > 0 ? `(${selected.size})` : ''}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
