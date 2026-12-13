import { useCallback, useEffect, useState } from 'react';
import type { IProject } from 'chat-list/types/api/user';
import { isProjectWikiActive } from 'chat-list/project-sources/wiki-enabled';
import { PROJECT_SOURCES_CHANGED_EVENT } from 'chat-list/project-sources/store';
import { wikiProcessedFiles } from 'chat-list/service/wiki';

export const WIKI_INDEX_CHANGED_EVENT = 'wiki_index_changed';

export function dispatchWikiIndexChanged(): void {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent(WIKI_INDEX_CHANGED_EVENT));
}

function normalizeTreePath(path: string): string {
    return path.replace(/^\/+/, '');
}

/** Match wiki ingest paths against file-tree `entry.path` (may be `/a/b` or `a/b`). */
export function isPathWikiIndexed(path: string, indexed: Set<string>): boolean {
    if (indexed.size === 0) return false;
    const n = normalizeTreePath(path);
    return indexed.has(path) || indexed.has(n) || indexed.has(`/${n}`);
}

/**
 * Project files tree: which paths are already in the wiki index (when wiki is active for the project).
 */
export function useWikiIndexedProjectFiles(project: IProject | null | undefined) {
    const wikiBadgeActive = isProjectWikiActive(project);
    const projectId = project?.id;
    const [wikiIndexedPaths, setWikiIndexedPaths] = useState<Set<string>>(new Set());

    const refresh = useCallback(async () => {
        if (!wikiBadgeActive || projectId === undefined || projectId === null) {
            setWikiIndexedPaths(new Set());
            return;
        }
        try {
            const files = await wikiProcessedFiles(projectId);
            const set = new Set<string>();
            for (const p of files) {
                set.add(p);
                set.add(normalizeTreePath(p));
            }
            setWikiIndexedPaths(set);
        } catch {
            setWikiIndexedPaths(new Set());
        }
    }, [wikiBadgeActive, projectId]);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    useEffect(() => {
        const onChanged = () => void refresh();
        window.addEventListener(WIKI_INDEX_CHANGED_EVENT, onChanged);
        window.addEventListener(PROJECT_SOURCES_CHANGED_EVENT, onChanged);
        return () => {
            window.removeEventListener(WIKI_INDEX_CHANGED_EVENT, onChanged);
            window.removeEventListener(PROJECT_SOURCES_CHANGED_EVENT, onChanged);
        };
    }, [refresh]);

    return { wikiBadgeActive, wikiIndexedPaths };
}