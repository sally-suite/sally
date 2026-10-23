/** Hash-router share link for enterprise project join flow. */
export function buildProjectShareUrl(projectId: number): string {
  const base = `${window.location.origin}${window.location.pathname}`.replace(/\/$/, '');
  return `${base}/#/project/join/${projectId}`;
}
