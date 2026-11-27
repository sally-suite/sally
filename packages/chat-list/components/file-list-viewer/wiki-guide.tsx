/**
 * wiki-guide.tsx — Wiki 引导页
 *
 * 当 Wiki 尚未构建或没有任何页面时显示，引导用户选择文件并开始构建。
 * 支持两种模式：选中文件构建 / 一键构建全部项目文件。
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpen, Sparkles, FilePlus, Zap, Loader2 } from 'lucide-react';

interface IWikiGuideProps {
    onAddFiles?: () => void;
    onStartBuildAll: () => void;
    building: boolean;
    progressMessage: string;
    onCancelBuild?: () => void;
    wikiCancelling?: boolean;
}

export default function WikiGuide(props: IWikiGuideProps) {
    const { onAddFiles, onStartBuildAll, building, progressMessage, onCancelBuild, wikiCancelling } = props;
    const { t } = useTranslation(['wiki', 'base']);

    return (
        <div className="flex flex-col items-center justify-center flex-1 text-center px-6 py-8 dark:bg-card">
            <BookOpen className="h-14 w-14 text-gray-300 dark:text-muted-foreground mb-3" />
            <h3 className="text-base font-semibold text-gray-700 dark:text-foreground mb-6">
                {t('guide_title')}
            </h3>

            {building ? (
                <div className="flex flex-col items-center gap-3 w-full max-w-[280px]">
                    <div className="flex flex-col items-center gap-2 px-4 py-3 rounded-lg bg-primary/10 text-primary text-sm w-full">
                        <Sparkles className="h-4 w-4 animate-pulse" />
                        <span className="text-xs">{progressMessage || t('guide_building')}</span>
                    </div>
                    <button
                        onClick={onCancelBuild}
                        disabled={wikiCancelling}
                        className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-gray-200 dark:border-border text-xs text-gray-500 dark:text-muted-foreground hover:text-red-500 dark:hover:text-red-400 hover:border-red-200 dark:hover:border-red-900 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                        {wikiCancelling ? t('base:common.cancelling', 'Cancelling...') : t('base:common.cancel', 'Cancel')}
                    </button>
                    {wikiCancelling && (
                        <div className="text-[10px] text-gray-400 dark:text-muted-foreground leading-tight">
                            {t('cancel_notice', 'Cancellation takes effect after the current operation completes.')}
                        </div>
                    )}
                </div>
            ) : (
                <div className="flex flex-col gap-3 w-full max-w-[240px]">
                    <button
                        onClick={onAddFiles}
                        className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary/90 transition-colors"
                    >
                        <FilePlus className="h-4 w-4" />
                        {t('tab_add_files', 'Add Files')}
                    </button>
                    <button
                        onClick={onStartBuildAll}
                        className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-gray-300 dark:border-border text-gray-700 dark:text-foreground text-sm hover:bg-gray-100 dark:hover:bg-accent transition-colors"
                    >
                        <Zap className="h-4 w-4" />
                        {t('guide_build_all')}
                    </button>
                </div>
            )}
        </div>
    );
}