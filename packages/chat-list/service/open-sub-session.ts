/**
 * Open a delegated child session (sub-agent delegation, design §6.6).
 *
 * Shared by the sidebar tree (useSessionHistory / desk nav-left) and the
 * delegate tool card jump links (ToolMessage). Mirrors the restore path in
 * use-session-history.ts but reads stores via getState() so it can be
 * called from non-hook contexts.
 */
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { getSession } from 'chat-list/service/session';
import imageStore from 'chat-list/utils/image';

export async function openSubSession(childSessionId: string, agentAction?: string) {
  const { plugins, plugin: currentPlugin } = useAgentStore.getState();
  const plg = plugins?.find((p) => p.action === (agentAction ?? currentPlugin?.action));
  if (plg) {
    plg.conversationId = childSessionId;
    chatActions.setPlugin?.(plg);
    chatActions.setMode?.(plg.action, 'chat');
  }

  // Child sessions are linear (no tree) — plain resetList restore. Fetch the
  // server-persisted record (SessionPersister writes it independently of the
  // parent); on failure restore an empty view. v2 续聊 opens the composer
  // for '#sub-' conversations (see composer/index.tsx).
  let messages: any[] = [];
  let memory: any[] = [];
  let images: Record<string, any> = {};
  let tasks: any[] = [];
  let tree: any;
  try {
    const detail = await getSession(childSessionId);
    if (detail) {
      messages = detail.messages || [];
      memory = detail.memory || [];
      images = detail.images || {};
      tasks = detail.tasks ?? [];
      tree = detail.tree;
    }
  } catch (e) {
    console.warn('open-sub-session: failed to load child session', e);
  }

  imageStore.load(images);
  useProjectStore.getState().setTasks?.(tasks);
  if (tree && chatActions.restoreTree) {
    chatActions.restoreTree(tree, messages, memory);
  } else {
    if (plg) plg.memory = memory;
    useSessionStore.getState().resetList(messages);
  }
}
