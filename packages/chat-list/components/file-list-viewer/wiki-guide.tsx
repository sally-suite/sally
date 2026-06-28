/**
 * wiki-guide.tsx — Wiki 引导页
 *
 * 当 Wiki 尚未构建或没有任何页面时显示，引导用户选择文件并开始构建。
 * 支持两种模式：选中文件构建 / 一键构建全部项目文件。
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpen, Sparkles, Play, Zap } from 'lucide-react';

interface IWikiGuideProps {
    selectedCount: number;
    onStartBuild: () => void;
    onStartBuildAll: () => void;
    building: boolean;
    progressMessage: string;
}

export default function WikiGuide(props: IWikiGuideProps) {
    const { selectedCount, onStartBuild, onStartBuildAll, building, progressMessage } = props;
    const { t } = useTranslation('wiki');

    return (
        <div className="flex flex-col items-center justify-center flex-1 text-center px-6 py-8 dark:bg-black">
            <BookOpen className="h-14 w-14 text-gray-300 dark:text-slate-600 mb-3" />
            <h3 className="text-base font-semibold text-gray-700 dark:text-slate-300 mb-6">
                {t('guide_title')}
            </h3>

            {building ? (
                <div className="flex flex-col items-center gap-2 px-4 py-3 rounded-lg bg-primary/10 text-primary text-sm w-full max-w-[280px]">
                    <Sparkles className="h-4 w-4 animate-pulse" />
                    <span className="text-xs">{progressMessage || t('guide_building')}</span>
                </div>
            ) : (
                <div className="flex flex-col gap-2 w-full max-w-[240px]">
                    <button
                        onClick={onStartBuild}
                        disabled={selectedCount === 0}
                        className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                        <Play className="h-4 w-4" />
                        {t('guide_build_selected', { count: selectedCount })}
                    </button>
                    <button
                        onClick={onStartBuildAll}
                        className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-slate-300 text-sm hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
                    >
                        <Zap className="h-4 w-4" />
                        {t('guide_build_all')}
                    </button>
                </div>
            )}
        </div>
    );
}