import { useCallback, useEffect, useState } from 'react';
import useUserState from 'chat-list/hook/useUserState';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import {
  getSessionsPaginated,
  getSession,
  getSubRuns,
  deleteSession,
  saveSession,
  Session,
  SubRunInfo,
} from 'chat-list/service/session';
import imageStore from 'chat-list/utils/image';

export function useSessionHistory(onClose?: () => void) {
  const { user } = useUserState();
  const plugin = useAgentStore((s) => s.plugin);
  const plugins = useAgentStore((s) => s.plugins);
  const currentProject = useProjectStore((s) => s.currentProject);
  const setTasks = useProjectStore((s) => s.setTasks);
  const messages = useSessionStore((s) => s.messages);
  const resetList = useSessionStore((s) => s.resetList);
  const restoreTree = chatActions.restoreTree;
  const setPlugin = chatActions.setPlugin;
  const setMode = chatActions.setMode;

  const [sessions, setSessions] = useState<Session[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);

  // Sub-agent fork tree (design §6.6): expandable child-session entries under
  // each parent row. Child runs are re-fetched (never cached stale) so a retry
  // fork or a status change shows up while the parent run is still going.
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [subRunsByParent, setSubRunsByParent] = useState<Record<string, SubRunInfo[]>>({});
  const [loadingSubRunIds, setLoadingSubRunIds] = useState<string[]>([]);

  const refreshSubRuns = useCallback(async (parentId: string) => {
    setLoadingSubRunIds((prev) => (prev.includes(parentId) ? prev : [...prev, parentId]));
    try {
      const runs = await getSubRuns(parentId);
      setSubRunsByParent((prev) => ({ ...prev, [parentId]: runs }));
    } catch (e) {
      console.error('session-history: failed to load sub runs', e);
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

  const loadSessions = useCallback(async () => {
    if (!user?.email) return;
    setLoadingSessions(true);
    try {
      const result = await getSessionsPaginated(0, 15, currentProject?.id);
      setSessions(result ?? []);
    } catch (e) {
      console.error('session-history: failed to load sessions', e);
    } finally {
      setLoadingSessions(false);
    }
    // Sub-agent fork: keep expanded parents' child-run lists live (new retry
    // children appear while the run is still active; statuses settle in place).
    for (const id of expandedIds) void refreshSubRuns(id);
  }, [currentProject?.id, user?.email, expandedIds, refreshSubRuns]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions, plugin?.conversationId, messages.length]);

  useEffect(() => {
    const handleHistoryChange = () => {
      loadSessions();
    };
    window.addEventListener('chat_history_changed', handleHistoryChange);
    return () => {
      window.removeEventListener('chat_history_changed', handleHistoryChange);
    };
  }, [loadSessions]);

  const restoreSession = useCallback(
    async (session: Session) => {
      const plg = plugins?.find((p) => p.action === session.agent);
      if (plg) {
        plg.conversationId = session.id;
        setPlugin?.(plg);
        setMode?.(plg.action, 'chat');
      }

      let full = session;
      try {
        const detail = await getSession(session.id);
        if (detail) full = detail;
      } catch (e) {
        console.error('session-history: failed to load session detail', e);
      }

      imageStore.load(full.images || {});
      setTasks?.(full.tasks ?? []);
      if (full.tree && restoreTree) {
        restoreTree(full.tree, full.messages || [], full.memory || []);
      } else {
        if (plg) {
          plg.memory = full.memory || [];
        }
        resetList(full.messages || []);
      }
      onClose?.();
    },
    [plugins, setPlugin, setMode, setTasks, restoreTree, resetList, onClose],
  );

  const removeSession = useCallback(
    async (sessionId: string, e: React.MouseEvent) => {
      e.stopPropagation();
      await deleteSession(sessionId);
      loadSessions();
    },
    [loadSessions],
  );

  // Open a forked child session (read-only in v1 — composer blocks sends for
  // '#sub-' conversation ids). Reuses the same restore path as parent rows.
  const restoreSubSession = useCallback(
    async (parentSess: Session, sub: SubRunInfo) => {
      await restoreSession({
        id: sub.childSessionId,
        agent: parentSess.agent,
      } as Session);
    },
    [restoreSession],
  );

  const togglePinSession = useCallback(async (sess: Session, e: React.MouseEvent) => {
    e.stopPropagation();

    let base = sess;
    const isLightweight = !sess.tree && !sess.memory;
    if (isLightweight) {
      try {
        const detail = await getSession(sess.id);
        if (detail) base = detail;
      } catch (err) {
        console.error('session-history: failed to load session detail for pin', err);
      }
    }

    if (isLightweight && base === sess) return;

    const updated = {
      ...base,
      pinned: !sess.pinned,
    };
    await saveSession(updated);
    loadSessions();
  }, [loadSessions]);

  return {
    sessions,
    loadingSessions,
    loadSessions,
    restoreSession,
    removeSession,
    togglePinSession,
    activeConversationId: plugin?.conversationId,
    expandedIds,
    toggleExpanded,
    subRunsByParent,
    loadingSubRunIds,
    restoreSubSession,
  };
}