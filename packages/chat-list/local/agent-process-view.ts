const KEY = 'sally-agent-process-view';

export function getAgentProcessViewEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  const raw = localStorage.getItem(KEY);
  if (raw === null) return true;
  return raw === 'true';
}

export function setAgentProcessViewEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(KEY, String(enabled));
}

export function toggleAgentProcessView(): boolean {
  const next = !getAgentProcessViewEnabled();
  setAgentProcessViewEnabled(next);
  return next;
}