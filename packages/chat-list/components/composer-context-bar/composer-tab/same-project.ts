import type { IProject } from 'chat-list/types/api/user';

export function sameProject(a: IProject | null | undefined, b: IProject | null | undefined): boolean {
    return !!a && !!b
        && a.id === b.id
        && (a.backend || 'local') === (b.backend || 'local')
        && (a.sourceId || '') === (b.sourceId || '')
        && (a.deviceId || '') === (b.deviceId || '');
}