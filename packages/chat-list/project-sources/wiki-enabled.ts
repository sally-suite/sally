import type { IProject } from 'chat-list/types/api/user';
import { getProjectWikiEnable } from 'chat-list/local/local';
import { projectRefFromProject } from './project-ref';
import { hasProjectSourceType } from './store';

function wikiEnableStorageKey(project: IProject): number | string {
    return project.sourceId ? `${project.sourceId}:${project.id}` : project.id;
}

/** Wiki tools/prompts: installed wiki source, or legacy localStorage toggle (pre–content-sources). */
export function isProjectWikiActive(project: IProject | null | undefined): boolean {
    if (!project || typeof project.id === 'undefined') return false;
    const ref = projectRefFromProject(project);
    if (ref && hasProjectSourceType(ref, 'wiki')) return true;
    return getProjectWikiEnable(wikiEnableStorageKey(project)) === true;
}