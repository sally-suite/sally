import { useCallback, useEffect, useState } from 'react';
import useUserState from 'chat-list/hook/useUserState';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import {
  getSessionsPaginated,
  getSession,
  deleteSession,
  saveSession,
  Session,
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
  }, [currentProject?.id, user?.email]);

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
  };
}