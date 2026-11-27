import React, { useState, useCallback, useRef, useEffect } from 'react';
import { Wand2, Search, Download, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { Button } from 'chat-list/components/ui/button';
import { Input } from 'chat-list/components/ui/input';
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import APIFunction from '@api/index';

interface SkillHubResult {
    slug: string;
    name: string;
    description: string;
    version: string;
    source: string;
}

interface SkillHubInstallStatus {
    slug: string;
    step: string;
    message: string;
}

export default function SkillHub() {
    const { t } = useTranslation(['base','skill']);
    const [searchKeyword, setSearchKeyword] = useState('');
    const [searchResults, setSearchResults] = useState<SkillHubResult[]>([]);
    const searchResultsRef = useRef<SkillHubResult[]>([]);
    useEffect(() => {
        searchResultsRef.current = searchResults;
    }, [searchResults]);
    const [searchLoading, setSearchLoading] = useState(false);
    const [searchError, setSearchError] = useState('');
    const [installStatus, setInstallStatus] = useState<Record<string, SkillHubInstallStatus>>({});
    const [hasSearched, setHasSearched] = useState(false);

    // SkillHub: search
    const handleSearch = useCallback(async () => {
        const keyword = searchKeyword.trim();
        if (!keyword) return;
        setSearchLoading(true);
        setSearchError('');
        setHasSearched(true);
        try {
            const data = await APIFunction.skillhubSearch({ keyword });
            setSearchResults(data?.results ?? []);
            if (data?.warnings?.length) {
                setSearchError(data.warnings.join('; '));
            }
        } catch (e: unknown) {
            const err = e as Error;
            setSearchError(err?.message || 'Search failed');
            setSearchResults([]);
        } finally {
            setSearchLoading(false);
        }
    }, [searchKeyword]);

    // SkillHub: install
    const handleInstall = useCallback(async (slug: string) => {
        setInstallStatus((prev) => ({
            ...prev,
            [slug]: { slug, step: 'downloading', message: t('skill:skillhub.status.starting', 'Starting...') },
        }));
        try {
            await APIFunction.skillhubInstall(
                { slug, dir: '.Sally/skills' },
                {},
                (done: boolean, line: string) => {
                    if (done) return;
                    try {
                        const evt = JSON.parse(line);
                        const { type, data } = evt;
                        if (type === 'done') {
                            setInstallStatus((prev) => ({
                                ...prev,
                                [slug]: { slug, step: 'done', message: t('skill:skillhub.status.install_success', { name: searchResultsRef.current.find(r => r.slug === slug)?.name || slug }) },
                            }));
                        } else if (type === 'error') {
                            setInstallStatus((prev) => ({
                                ...prev,
                                [slug]: { slug, step: 'error', message: data.message || t('skill:skillhub.status.install_failed', 'Install failed') },
                            }));
                        } else if (type === 'progress') {
                            const stepKey = data.step || 'progress';
                            const localizedMessage = stepKey === 'downloading'
                                ? t('skill:skillhub.status.downloading', 'Downloading...')
                                : data.message || '';
                            setInstallStatus((prev) => ({
                                ...prev,
                                [slug]: { slug, step: stepKey, message: localizedMessage },
                            }));
                        }
                    } catch {
                        // ignore parse errors from non-JSON lines
                    }
                },
            );
        } catch (e: unknown) {
            const err = e as Error;
            setInstallStatus((prev) => ({
                ...prev,
                [slug]: { slug, step: 'error', message: err?.message || t('skill:skillhub.status.install_failed', 'Install failed') },
            }));        
        }
    }, [t]);

    const handleSearchKeyDown = useCallback(
        (e: React.KeyboardEvent) => {
            if (e.key === 'Enter') {
                handleSearch();
            }
        },
        [handleSearch],
    );

    const isIdle = !hasSearched;

    return (
        <div className="h-full flex flex-col overflow-hidden relative">
            {/* Search Section with Animation */}
            <div
                className={cn(
                    'flex flex-col transition-all duration-500 ease-in-out shrink-0',
                    isIdle
                        ? 'absolute inset-0 pt-[25%] items-center z-10'
                        : 'relative border-b dark:border-border px-2 py-2'
                )}
            >
                {/* Icon - shown only in idle state */}
                <div
                    className={cn(
                        'flex flex-col items-center transition-all duration-500 ease-in-out overflow-hidden',
                        isIdle ? 'opacity-100 max-h-40 mb-4' : 'opacity-0 max-h-0 mb-0'
                    )}
                >
                    <div className="w-16 h-16 rounded-2xl bg-primary/10 dark:bg-primary/20 flex items-center justify-center mb-3">
                        <Wand2 className="h-8 w-8 text-primary" />
                    </div>
                    <span className="text-base font-semibold text-gray-800 dark:text-foreground">
                        {t('skill:skillhub.title', 'SkillHub')}
                    </span>
                    <span className="text-xs text-gray-400 dark:text-muted-foreground mt-1">
                        {t('skill:skillhub.subtitle', 'Search and install skills')}
                    </span>
                </div>

                {/* Search Input - unified with embedded icon */}
                <div
                    className={cn(
                        'transition-all duration-500 ease-in-out',
                        isIdle ? 'w-[85%] max-w-[280px]' : 'w-full'
                    )}
                >
                    <div className="relative flex-1">
                        <Input
                            placeholder={t('skill:skillhub.search_placeholder', 'Search skills...')}
                            value={searchKeyword}
                            onChange={(e) => setSearchKeyword(e.target.value)}
                            onKeyDown={handleSearchKeyDown}
                            className={cn(
                                'w-full pr-10 transition-all duration-500 ease-in-out',
                                isIdle
                                    ? 'h-10 text-sm bg-gray-50 dark:bg-card border-gray-200 dark:border-border'
                                    : 'h-8 text-xs'
                            )}
                        />
                        {/* Embedded search icon / loading spinner */}
                        <button
                            onClick={handleSearch}
                            disabled={searchLoading || !searchKeyword.trim()}
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-gray-200 dark:hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent transition-colors"
                            title={t('skill:skillhub.search', 'Search')}
                        >
                            {searchLoading ? (
                                <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
                            ) : (
                                <Search className={cn(
                                    'text-gray-400 transition-all duration-500',
                                    isIdle ? 'h-4 w-4' : 'h-3.5 w-3.5'
                                )} />
                            )}
                        </button>
                    </div>
                </div>
            </div>

            {/* Results Section */}
            <div
                className={cn(
                    'flex-1 overflow-y-auto px-2 py-2 space-y-2 transition-all duration-500',
                    isIdle ? 'opacity-0 pointer-events-none' : 'opacity-100'
                )}
            >
                {searchError && (
                    <div className="flex items-start gap-1.5 px-2 py-1.5 text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 rounded">
                        <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                        <span>{searchError}</span>
                    </div>
                )}

                {searchResults.length === 0 && !searchLoading && hasSearched ? (
                    <div className="flex flex-col items-center justify-center py-10 text-center">
                        <span className="text-xs text-gray-400 dark:text-muted-foreground">
                            {t('skill:skillhub.no_results', 'No results found')}
                        </span>
                    </div>
                ) : (
                    searchResults.map((item) => {
                        const status = installStatus[item.slug];
                        const isInstalling = status && status.step !== 'done' && status.step !== 'error';
                        const isDone = status?.step === 'done';
                        const isError = status?.step === 'error';

                        return (
                            <div
                                key={item.slug}
                                className="rounded-md border border-gray-200 dark:border-border p-2.5 hover:border-gray-300 dark:hover:border-border transition-colors"
                            >
                                <div className="flex items-start gap-1.5">
                                    <Wand2 className="h-3.5 w-3.5 text-primary mt-0.5 shrink-0" />
                                    <div className="flex-1 min-w-0">
                                        <div className="text-xs font-medium text-gray-800 dark:text-foreground truncate">
                                            {item.name}
                                        </div>
                                        <div className="text-[11px] text-gray-500 dark:text-muted-foreground mt-0.5 line-clamp-2">
                                            {item.description}
                                        </div>
                                        <div className="flex items-center gap-2 mt-1.5">
                                            <span className="text-[10px] text-gray-400 dark:text-muted-foreground">
                                                v{item.version} · {item.source}
                                            </span>
                                        </div>
                                        {status?.message && (
                                            <div
                                                className={cn(
                                                    'text-[10px] mt-1',
                                                    isError && 'text-red-500',
                                                    isDone && 'text-green-600 dark:text-green-400',
                                                    isInstalling && 'text-blue-500',
                                                )}
                                            >
                                                {status.message}
                                            </div>
                                        )}
                                    </div>
                                    <div className="shrink-0">
                                        {isInstalling ? (
                                            <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
                                        ) : isDone ? (
                                            <CheckCircle2 className="h-4 w-4 text-green-500" />
                                        ) : isError ? (
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                onClick={() => handleInstall(item.slug)}
                                                className="h-6 px-2 text-[10px]"
                                            >
                                                <Download className="h-3 w-3 mr-0.5" />
                                                {t('skill:skillhub.retry', 'Retry')}
                                            </Button>
                                        ) : (
                                            <Button
                                                size="sm"
                                                onClick={() => handleInstall(item.slug)}
                                                className="h-6 px-2 text-[10px]"
                                            >
                                                <Download className="h-3 w-3 mr-0.5" />
                                                {t('skill:skillhub.install', 'Install')}
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
}