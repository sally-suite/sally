/**
 * Shared small formatting helpers (single source of truth, reused by the
 * trace-view ledger and the per-message usage chip).
 * @module utils/format
 */

/** Compact token count: 1234 → 1.2k (same format as DeepSeek Harness). */
export function formatTokens(n: number): string {
  if (!Number.isFinite(n)) return '0';
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(Math.round(n));
}

/** Cache-hit percentage from prompt/cache buckets; null when not reported. */
export function cacheHitPercent(promptTokens: number, cacheReadTokens?: number): number | null {
  if (!cacheReadTokens || cacheReadTokens <= 0 || promptTokens <= 0) return null;
  return Math.round((cacheReadTokens / promptTokens) * 100);
}