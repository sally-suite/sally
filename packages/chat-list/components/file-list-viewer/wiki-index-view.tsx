/**
 * wiki-index-view.tsx — Wiki 目录页
 *
 * 展示 Wiki 的三层结构：entities / concepts / synthesis，
 * 每个分类下的页面以树形列表展示，点击进入详情。
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight, ChevronDown, FileText, Box, Lightbulb, Layers, Network, Check } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import { WikiListData, WikiPageEntry } from 'chat-list/service/wiki';

interface IWikiIndexViewProps {
    data: WikiListData;
    onSelectPage: (pagePath: string) => void;
    currentPage?: string;
    /** 打开知识图谱（走 onPreviewFile 虚拟预览链路，在右侧预览面板展示） */
    onOpenGraph?: () => void;
    /** 已勾选的页面路径（相对 wiki/ 目录，如 'entities/xxx.md'） */
    selectedPages?: Set<string>;
    /** 勾选/取消勾选某个页面（不触发预览） */
    onToggleSelectPage?: (pagePath: string) => void;
}

interface SectionConfig {
    key: 'entities' | 'concepts' | 'synthesis';
    label: string;
    icon: React.ReactNode;
    items: WikiPageEntry[];
}

export default function WikiIndexView(props: IWikiIndexViewProps) {
    const { data, onSelectPage, currentPage, onOpenGraph, selectedPages, onToggleSelectPage } = props;
    const { t } = useTranslation('wiki');
    const [expandedSections, setExpandedSections] = useState<Set<string>>(
        new Set(['entities', 'concepts', 'synthesis']),
    );

    const toggleSection = (key: string) => {
        const updated = new Set(expandedSections);
        if (updated.has(key)) {
            updated.delete(key);
        } else {
            updated.add(key);
        }
        setExpandedSections(updated);
    };

    const sections: SectionConfig[] = [
        {
            key: 'entities',
            label: t('index_entities'),
            icon: <Box className="h-3.5 w-3.5" />,
            items: data.entities,
        },
        {
            key: 'concepts',
            label: t('index_concepts'),
            icon: <Lightbulb className="h-3.5 w-3.5" />,
            items: data.concepts,
        },
        {
            key: 'synthesis',
            label: t('index_synthesis'),
            icon: <Layers className="h-3.5 w-3.5" />,
            items: data.synthesis,
        },
    ];

    return (
        <div className="relative flex flex-col h-full overflow-y-auto dark:bg-card">
            {/* Stats header */}
            <div className="px-3 py-3 border-b dark:border-border">
                <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-gray-600 dark:text-muted-foreground">
                        {data.stats.totalPages} {t('index_pages')}
                    </span>
                    <div className="flex items-center gap-2">
                        <span className="text-[10px] text-gray-400 dark:text-muted-foreground">
                            {t('index_updated')} {formatDate(data.stats.lastUpdate, t('index_never'))}
                        </span>
                        <button
                            onClick={() => onOpenGraph?.()}
                            className="p-1.5 rounded hover:bg-gray-100 dark:hover:bg-accent text-gray-400 dark:text-muted-foreground hover:text-primary dark:hover:text-primary transition-colors"
                            title={t('graph_title', 'Knowledge Graph')}
                        >
                            <Network className="h-3.5 w-3.5" />
                        </button>
                    </div>
                </div>
            </div>

            {/* Sections */}
            <div className="flex-1 overflow-y-auto py-1">
                {sections.map((section) => (
                    <div key={section.key}>
                        {/* Section header */}
                        <button
                            onClick={() => toggleSection(section.key)}
                            className="flex items-center gap-1.5 px-3 py-1.5 w-full text-left hover:bg-gray-100 dark:hover:bg-accent transition-colors"
                        >
                            {expandedSections.has(section.key) ? (
                                <ChevronDown className="h-3 w-3 text-gray-400 dark:text-muted-foreground shrink-0" />
                            ) : (
                                <ChevronRight className="h-3 w-3 text-gray-400 dark:text-muted-foreground shrink-0" />
                            )}
                            <span className="text-gray-400 dark:text-muted-foreground">
                                {section.icon}
                            </span>
                            <span className="text-xs font-medium text-gray-600 dark:text-muted-foreground">
                                {section.label}
                            </span>
                            <span className="text-[10px] text-gray-400 dark:text-muted-foreground ml-auto">
                                {section.items.length}
                            </span>
                        </button>

                        {/* Section items */}
                        {expandedSections.has(section.key) && (
                            <div className="ml-5">
                                {section.items.length === 0 ? (
                                    <div className="px-8 py-2 text-[11px] text-gray-400 dark:text-muted-foreground italic">
                                        {t('index_no_pages')}
                                    </div>
                                ) : (
                                    section.items.map((item) => (
                                        <div
                                            key={item.path}
                                            className={cn(
                                                'flex items-center gap-1.5 pl-1 pr-3 py-1 text-xs transition-colors rounded',
                                                currentPage === item.path
                                                    ? 'bg-primary/10 text-primary font-medium'
                                                    : 'text-gray-700 dark:text-foreground hover:bg-gray-100 dark:hover:bg-accent',
                                            )}
                                        >
                                            {/* checkbox: add page to chat context */}
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    onToggleSelectPage?.(item.path);
                                                }}
                                                className={cn(
                                                    "h-3 w-3 rounded border flex items-center justify-center flex-shrink-0 transition-colors cursor-pointer",
                                                    selectedPages?.has(item.path)
                                                        ? "bg-primary border-primary"
                                                        : "border-gray-300 dark:border-border bg-white dark:bg-card"
                                                )}
                                                title={t('index_select_page', 'Select for chat')}
                                            >
                                                {selectedPages?.has(item.path) && (
                                                    <Check className="h-2 w-2 text-white stroke-[3]" />
                                                )}
                                            </button>
                                            <button
                                                onClick={() => onSelectPage(item.path)}
                                                className="flex items-center gap-1.5 py-0.5 flex-1 min-w-0 text-left"
                                            >
                                                <FileText className="h-3 w-3 shrink-0 opacity-60" />
                                                <span className="truncate">{item.title}</span>
                                            </button>
                                        </div>
                                    ))
                                )}
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
}

function formatDate(isoString: string, neverLabel: string): string {
    if (!isoString || isoString === 'never' || isoString === 'unknown') return neverLabel;
    try {
        const d = new Date(isoString);
        return `${d.getMonth() + 1}/${d.getDate()}`;
    } catch {
        return isoString;
    }
}