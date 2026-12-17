/**
 * Stable id for the desk embedded browser layer (one WebContentsView per window).
 * Agent `browser_*` tools may use conversation-scoped loop sessionIds; Main aliases
 * every id to this single view.
 */
export const DESK_EMBEDDED_BROWSER_VIEW_ID = 'sally-desk-embedded-browser';

/** WebContentsView layout / IPC / history navigate — always the singleton view. */
export function resolveEmbeddedBrowserViewSessionId(
    _plugin?: unknown,
    _chatId?: unknown,
): string {
    return DESK_EMBEDDED_BROWSER_VIEW_ID;
}

/** @deprecated Use resolveEmbeddedBrowserViewSessionId for embedded browser UI. */
export function resolveAgentSessionId(plugin: unknown, chatId: unknown): string {
    return resolveEmbeddedBrowserViewSessionId(plugin, chatId);
}