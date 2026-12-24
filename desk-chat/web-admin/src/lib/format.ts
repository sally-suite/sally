/** 数字缩写：1234 -> 1.2K，3400000 -> 3.40M */
export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '0';
  if (Math.abs(n) >= 100000000) return (n / 100000000).toFixed(2) + '亿';
  if (Math.abs(n) >= 1000000) return (n / 1000000).toFixed(2) + 'M';
  if (Math.abs(n) >= 1000) return (n / 1000).toFixed(1) + 'K';
  return String(Math.round(n));
}

/** 毫秒延迟：830 -> 830ms，1500 -> 1.50s */
export function formatLatency(ms: number): string {
  if (!ms) return '0ms';
  if (ms >= 1000) return (ms / 1000).toFixed(2) + 's';
  return Math.round(ms) + 'ms';
}

/** 百分比：0.372 -> 37.2% */
export function formatPercent(ratio: number): string {
  return (ratio * 100).toFixed(1) + '%';
}

/** 日期轴标签：2026-08-29T00:00:00.000Z -> 8/29 */
export function formatDayLabel(day: string): string {
  const d = new Date(day);
  if (Number.isNaN(d.getTime())) return day;
  return `${d.getMonth() + 1}/${d.getDate()}`;
}
