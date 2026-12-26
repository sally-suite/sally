/**
 * Sub-agent delegation tree state (design §6.6): expandable child-session entries
 * under each parent row. Shared by the enterprise/web history list
 * (use-session-history.ts) and the desktop nav-left list (index.desk.tsx).
 *
 * Child runs are re-fetched (never cached stale) so a retry delegate or a status
 * change shows up while the parent run is still going.
 */
import { useCallback, useState } from 'react';
import { getSubRuns, Session, SubRunInfo } from 'chat-list/service/session';

export function useSubRunTree() {
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [subRunsByParent, setSubRunsByParent] = useState<Record<string, SubRunInfo[]>>({});
  const [loadingSubRunIds, setLoadingSubRunIds] = useState<string[]>([]);

  const refreshSubRuns = useCallback(async (parentId: string) => {
    setLoadingSubRunIds((prev) => (prev.includes(parentId) ? prev : [...prev, parentId]));
    try {
      const runs = await getSubRuns(parentId);
      setSubRunsByParent((prev) => ({ ...prev, [parentId]: runs }));
    } catch (e) {
      console.error('sub-run-tree: failed to load sub runs', e);
    } finally {
      setLoadingSubRunIds((prev) => prev.filter((id) => id !== parentId));
    }
  }, []);

  const toggleExpanded = useCallback((sess: Session) => {
    const isExpanded = expandedIds.includes(sess.id);
    setExpandedIds((prev) =>
      isExpanded ? prev.filter((id) => id !== sess.id) : [...prev, sess.id],
    );
    if (!isExpanded) void refreshSubRuns(sess.id);
  }, [expandedIds, refreshSubRuns]);

  // Keep expanded parents' child-run lists live (new retry children appear
  // while the run is still active; statuses settle in place). Call after each
  // session-list reload.
  const refreshExpanded = useCallback(() => {
    for (const id of expandedIds) void refreshSubRuns(id);
  }, [expandedIds, refreshSubRuns]);

  return {
    expandedIds,
    subRunsByParent,
    loadingSubRunIds,
    toggleExpanded,
    refreshSubRuns,
    refreshExpanded,
  };
}
