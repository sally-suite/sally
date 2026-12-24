import { useContext, useEffect, useRef } from 'react';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { getScopedMcpGatewayUrl } from 'chat-list/config/site-scoped';
import { cancelAgentLoopRun } from 'chat-list/service/agent-loop';
import { UserContext } from 'chat-list/store/userContext';

/**
 * Keeps MCP gateway URL aligned with BackendScope and aborts in-flight agent
 * work when the user switches projects or remote auth changes.
 */
export default function DeskScopeBridge() {
  const plugin = useAgentStore((s) => s.plugin);
  const setMCPGatewayUrl = chatActions.setMCPGatewayUrl;
  const stopAgent = chatActions.stopAgent;
  // Enterprise login / logout flips `user.isRemoteAuthenticated` — re-sync the
  // MCP gateway (no window events; UserContext user state is the source).
  const remoteAuthed = useContext(UserContext)?.user?.isRemoteAuthenticated;
  const remoteAuthedRef = useRef(remoteAuthed);
  const lastProjectKeyRef = useRef<string>('');

  useEffect(() => {
    const syncMcp = () => {
      const url = getScopedMcpGatewayUrl();
      setMCPGatewayUrl?.(url);
    };

    const onBackendScope = () => {
      syncMcp();
    };

    const onProjectChanged = (ev: Event) => {
      const proj = (ev as CustomEvent)?.detail;
      const key = proj ? `${proj.backend || 'local'}:${proj.id}` : '';
      if (lastProjectKeyRef.current && key && lastProjectKeyRef.current !== key) {
        stopAgent?.();
        if (typeof window.abort === 'function') window.abort();
        void abortAgentLoop(plugin);
      }
      if (key) lastProjectKeyRef.current = key;
      syncMcp();
    };

    syncMcp();
    window.addEventListener('backend_scope_changed', onBackendScope);
    window.addEventListener('project_changed', onProjectChanged);

    return () => {
      window.removeEventListener('backend_scope_changed', onBackendScope);
      window.removeEventListener('project_changed', onProjectChanged);
    };
  }, [setMCPGatewayUrl, stopAgent, plugin]);

  // Re-sync the MCP gateway when enterprise auth flips (login / logout).
  useEffect(() => {
    if (remoteAuthedRef.current === remoteAuthed) return;
    remoteAuthedRef.current = remoteAuthed;
    setMCPGatewayUrl?.(getScopedMcpGatewayUrl());
  }, [remoteAuthed, setMCPGatewayUrl]);

  return null;
}

function abortAgentLoop(plugin: any) {
  const sessionId =
    plugin?.getServerSessionId?.() || plugin?.conversationId;
  if (!sessionId) return;
  void cancelAgentLoopRun(sessionId).catch(() => undefined);
}
