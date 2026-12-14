/** Agent-loop / bridge session id for embedded browser WebContentsView. */
export function resolveAgentSessionId(plugin: unknown, chatId: unknown): string {
    const p = plugin as { getServerSessionId?: () => string; conversationId?: string } | null | undefined;
    if (p?.getServerSessionId) {
        return p.getServerSessionId();
    }
    if (p?.conversationId) return String(p.conversationId);
    if (chatId != null && chatId !== '') return String(chatId);
    return 'sally-default';
}