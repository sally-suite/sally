/**
 * Session-level token totals: additive fold over every assistant message that
 * carries `usage` (one bucket set per turn, Harness token-meter style).
 * Cache hit rate is token-weighted (Σread / Σprompt), never an average of
 * per-turn percentages. Hidden entirely when no turn reported usage.
 * @module components/session-usage
 */

import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { IChatMessage, TokenUsage } from 'chat-list/types/message';
import { formatTokens, cacheHitPercent } from 'chat-list/utils/format';

export function sumUsage(messages: IChatMessage[]): TokenUsage | null {
  let total: TokenUsage | null = null;
  for (const msg of messages) {
    const u = msg?.usage;
    if (!u) continue;
    if (!total) total = { promptTokens: 0, completionTokens: 0, totalTokens: 0, calls: 0 };
    total.promptTokens += Number(u.promptTokens ?? 0);
    total.completionTokens += Number(u.completionTokens ?? 0);
    total.totalTokens += Number(u.totalTokens ?? 0);
    total.calls += Number(u.calls ?? 0);
    if (u.cacheReadTokens !== undefined) {
      total.cacheReadTokens = (total.cacheReadTokens ?? 0) + Number(u.cacheReadTokens);
    }
  }
  return total;
}

export default function SessionUsage({ messages }: { messages: IChatMessage[] }) {
  const { t } = useTranslation();
  const total = useMemo(() => sumUsage(messages), [messages]);
  if (!total) return null;
  const hit = cacheHitPercent(total.promptTokens, total.cacheReadTokens);
  return (
    <span
      className="text-[11px] text-gray-400 dark:text-muted-foreground select-none whitespace-nowrap"
      title={`session total · input ↑${total.promptTokens} · output ↓${total.completionTokens} · ${total.calls} model calls${total.cacheReadTokens ? ` · cache hit ${total.cacheReadTokens}/${total.promptTokens} tokens` : ''}`}
    >
      ↑{formatTokens(total.promptTokens)} ↓{formatTokens(total.completionTokens)} · {total.calls} calls
      {hit !== null && <span> · {t('common.cache_hit', '缓存')} {hit}%</span>}
    </span>
  );
}