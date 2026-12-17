import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Loader2, Store, Wand2 } from 'lucide-react';
import { SallyFileService } from 'chat-list/service/file/sally-file';
import { FileEntry } from 'chat-list/service/file';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { chatHomePathForProject } from 'chat-list/utils/chat-project-path';
import SkillHub from 'chat-list/components/skills-panel/skillhub';
import Markdown from 'chat-list/components/markdown/plain';
import { Button } from 'chat-list/components/ui/button';
import { cn } from 'chat-list/lib/utils';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from 'chat-list/components/ui/dialog';

/**
 * Mobile /skills page: full-screen skill list and preview sheet (see skills-workspace.tsx on desktop).
 */
export default function SkillsWorkspace() {
    const { t } = useTranslation(['base']);
    const navigate = useNavigate();
    const mergeDataContextItems = useComposerStore((s) => s.mergeDataContextItems);
    const removeDataContextItemByType = useComposerStore((s) => s.removeDataContextItemByType);
    const currentProject = useProjectStore((s) => s.currentProject);
    const projectHome = chatHomePathForProject(currentProject || { id: 0, backend: 'local' });

    const skillService = useMemo(() => new SallyFileService('skills'), []);

    const [skills, setSkills] = useState<FileEntry[]>([]);
    const [loadingList, setLoadingList] = useState(true);
    const [activeTab, setActiveTab] = useState<'skills' | 'skillhub'>('skills');
    // Bump refreshKey when switching back to skills tab (pick up SkillHub installs)
    const [refreshKey, setRefreshKey] = useState(0);
    const [preview, setPreview] = useState<{ name: string; path: string } | null>(null);
    const [content, setContent] = useState('');
    const [loadingContent, setLoadingContent] = useState(false);

    useEffect(() => {
        let cancelled = false;
        setLoadingList(true);
        skillService
            .readDir('', { recursive: false })
            .then((entries) => {
                if (cancelled) return;
                // Skill = directory under skills/ with SKILL.md, or a root-level .md file
                const list = entries
                    .filter((e) => e.isDirectory || /\.md$/i.test(e.name))
                    .sort((a, b) => a.name.localeCompare(b.name));
                setSkills(list);
            })
            .catch((err) => {
                console.error('SkillsWorkspace(mobile): list skills failed', err);
            })
            .finally(() => {
                if (!cancelled) setLoadingList(false);
            });
        return () => {
            cancelled = true;
        };
    }, [skillService, refreshKey]);

    const switchTab = useCallback((tab: 'skills' | 'skillhub') => {
        setActiveTab(tab);
        if (tab === 'skills') setRefreshKey((k) => k + 1);
    }, []);

    const openPreview = useCallback(
        async (entry: FileEntry) => {
            // Directory skills → SKILL.md; root .md files → file itself
            const path = entry.isDirectory ? `${entry.path}/SKILL.md` : entry.path;
            setPreview({ name: entry.name, path });
            setContent('');
            setLoadingContent(true);
            try {
                setContent(await skillService.readText(path));
            } catch {
                setContent(t('skill:no_skill_md', '未找到 SKILL.md'));
            } finally {
                setLoadingContent(false);
            }
        },
        [skillService, t],
    );

    const handleUse = useCallback(() => {
        if (!preview) return;
        // Same path normalization as desktop: relative path without leading slash
        const path = preview.path.replace(/^\/+/, '');
        removeDataContextItemByType?.('file');
        mergeDataContextItems?.([{ type: 'file', data: { path } }]);
        setPreview(null);
        navigate(projectHome);
    }, [preview, removeDataContextItemByType, mergeDataContextItems, navigate, projectHome]);

    return (
        <div className="flex h-full w-full flex-col overflow-hidden bg-white dark:bg-card">
            {/* Header: back + Skills | SkillHub tabs */}
            <div className="flex shrink-0 items-center gap-2 border-b border-gray-200 px-2 py-2 dark:border-border">
                <button
                    type="button"
                    onClick={() => navigate(projectHome)}
                    aria-label={t('base:common.close', 'Close')}
                    className="-ml-1 flex h-9 w-9 items-center justify-center rounded-lg text-gray-700 active:bg-gray-200 dark:text-foreground dark:active:bg-accent"
                >
                    <ChevronLeft size={20} />
                </button>
                <div className="flex min-w-0 flex-1 items-center rounded-lg bg-gray-100 p-0.5 dark:bg-card">
                    <button
                        type="button"
                        onClick={() => switchTab('skills')}
                        className={cn(
                            'flex min-w-0 flex-1 items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors',
                            activeTab === 'skills'
                                ? 'bg-white text-gray-900 shadow-sm dark:bg-secondary dark:text-foreground'
                                : 'text-gray-500 active:text-gray-800 dark:text-muted-foreground dark:active:text-foreground',
                        )}
                    >
                        <Wand2 size={14} />
                        <span className="truncate">{t('base:common.skill', 'Skills')}</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => switchTab('skillhub')}
                        className={cn(
                            'flex min-w-0 flex-1 items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors',
                            activeTab === 'skillhub'
                                ? 'bg-white text-gray-900 shadow-sm dark:bg-secondary dark:text-foreground'
                                : 'text-gray-500 active:text-gray-800 dark:text-muted-foreground dark:active:text-foreground',
                        )}
                    >
                        <Store size={14} />
                        <span className="truncate">SkillHub</span>
                    </button>
                </div>
            </div>

            {/* Tab content */}
            <div className="flex-1 overflow-hidden">
                {activeTab === 'skillhub' ? (
                    <div className="h-full overflow-y-auto">
                        <SkillHub />
                    </div>
                ) : (
                    <div className="h-full overflow-y-auto">
                        {loadingList ? (
                            <div className="flex h-32 items-center justify-center">
                                <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
                            </div>
                        ) : skills.length === 0 ? (
                            <div className="px-4 py-8 text-center text-sm text-muted-foreground">
                                {t('skill:no_skills', '暂无技能')}
                            </div>
                        ) : (
                            skills.map((entry) => (
                                <button
                                    key={entry.path}
                                    type="button"
                                    onClick={() => void openPreview(entry)}
                                    className="flex w-full items-center gap-3 border-b border-gray-100 px-4 py-3 text-left transition-colors active:bg-gray-100 dark:border-border/60 dark:active:bg-accent"
                                >
                                    <Wand2 size={16} className="shrink-0 text-primary" />
                                    <span className="min-w-0 flex-1 truncate text-sm">{entry.name}</span>
                                    <ChevronRight size={16} className="shrink-0 text-gray-400" />
                                </button>
                            ))
                        )}
                    </div>
                )}
            </div>

            {/* Preview sheet */}
            <Dialog open={!!preview} onOpenChange={(open) => { if (!open) setPreview(null); }}>
                <DialogContent>
                    <DialogHeader className="items-start text-left">
                        <DialogTitle className="truncate pr-8">{preview?.name}</DialogTitle>
                        <DialogDescription className="truncate pr-8">{preview?.path}</DialogDescription>
                    </DialogHeader>
                    <div className="max-h-[55dvh] min-h-[120px] overflow-y-auto rounded-lg bg-muted/40 p-3">
                        {loadingContent ? (
                            <div className="flex h-24 items-center justify-center">
                                <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
                            </div>
                        ) : (
                            <Markdown className="text-sm">{content}</Markdown>
                        )}
                    </div>
                    <DialogFooter>
                        <Button
                            className="w-full"
                            disabled={loadingContent}
                            onClick={handleUse}
                        >
                            {t('skill:use_skill', '使用')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
