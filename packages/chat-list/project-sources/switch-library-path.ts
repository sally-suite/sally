import {
    joinProjectHomePath,
    joinProjectSourcePath,
    parseSourceInstanceIdFromPathname,
} from 'chat-list/utils/chat-project-path';
import { CHAT_HISTORY_SOURCE_INSTANCE_ID } from './constants';
import { findProjectSourcePlugin, loadProjectSourcePlugins } from './store';

/**
 * When switching projects, preserve library sub-view with §8.3 fallbacks.
 */
export function resolveTargetLibraryPath(
    pathname: string,
    targetProjectHome: string,
    fromProjectRef: string | null,
    toProjectRef: string | null,
): string {
    const p = pathname || '';
    if (p.endsWith('/files') || p === '/files') {
        return joinProjectHomePath(targetProjectHome, 'files');
    }
    const instanceId = parseSourceInstanceIdFromPathname(p);
    if (!instanceId) {
        return targetProjectHome;
    }
    // Built-in chat history exists in every project — always preserve the view.
    if (instanceId === CHAT_HISTORY_SOURCE_INSTANCE_ID) {
        return joinProjectSourcePath(targetProjectHome, instanceId);
    }
    const targetPlugins = toProjectRef ? loadProjectSourcePlugins(toProjectRef) : [];
    if (targetPlugins.some((pl) => pl.id === instanceId && pl.enabled)) {
        return joinProjectSourcePath(targetProjectHome, instanceId);
    }
    const leaving = fromProjectRef ? findProjectSourcePlugin(fromProjectRef, instanceId) : undefined;
    const typeId = leaving?.typeId;
    if (typeId) {
        const match = targetPlugins.find((pl) => pl.typeId === typeId && pl.enabled);
        if (match) {
            return joinProjectSourcePath(targetProjectHome, match.id);
        }
    }
    return joinProjectHomePath(targetProjectHome, 'files');
}