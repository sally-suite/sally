import { useCallback, useRef } from 'react';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import {
  createTree,
  buildTreeFromMessages,
  startTurn,
  appendToCurrentTurn,
  finishTurn,
  appendPlaceholder,
  forkAtTurn,
  updateTurnMsgRef,
  getPathToRoot,
  rebuildMemoryFromPath,
  rebuildMessagesFromPath,
  getActivePathIds,
  deserializeTree,
} from '../utils/tree';
import { IChatTree, IChatTreeSnapshot } from '../types/tree';
import { IChatMessage } from '../types/message';
import { IMessageBody } from '../types/chat';
import { uuid } from '../utils';

interface UseChatTreeOptions {
  resetList: (msgs: IChatMessage[]) => void;
  getPlugin: () => { memory: IMessageBody[]; setMemory: (m: IMessageBody[]) => void; conversationId: string; stop: () => void } | null;
}

export function useChatTree(options: UseChatTreeOptions) {
  const { resetList, getPlugin } = options;
  // chatTree 状态在 session-store（非序列化的 treeRef / msgNodeMap 留在本 hook 实例内）
  const chatTree = useSessionStore((s) => s.chatTree);
  const setChatTree = useSessionStore((s) => s.setChatTree);
  const treeRef = useRef<IChatTree | null>(null);
  const msgNodeMap = useRef<Map<string, string>>(new Map());

  const initTree = useCallback((conversationId: string) => {
    const tree = createTree(conversationId);
    treeRef.current = tree;
    msgNodeMap.current.clear();
    setChatTree({ ...tree });
    return tree;
  }, []);

  /** Build the initial tree from linear messages + memory (linear → tree mode). */
  const initTreeFromMessages = useCallback((
    conversationId: string,
    messages: IChatMessage[],
    memory: IMessageBody[],
  ) => {
    const tree = buildTreeFromMessages(conversationId, messages, memory);
    treeRef.current = tree;
    msgNodeMap.current.clear();
    for (const node of Object.values(tree.nodes)) {
      node.msgRefs.forEach(m => msgNodeMap.current.set(m._id, node.id));
    }
    setChatTree({ ...tree });
    return tree;
  }, []);

  /** User send — start a new turn */
  const onUserSend = useCallback((msg: IChatMessage, memory: IMessageBody) => {
    const tree = treeRef.current;
    if (!tree) return;

    // Parent: if activeNode is a placeholder, use its parent; otherwise use activeNode
    let parentId = tree.activeNodeId;
    const activeNode = tree.nodes[parentId];
    if (activeNode?.kind === 'placeholder') {
      parentId = activeNode.parentId || tree.rootId;
    }

    startTurn(tree, parentId, msg, memory);
    tree.activeNodeId = msg._id;
    msgNodeMap.current.set(msg._id, msg._id);

    treeRef.current = { ...tree };
    setChatTree({ ...tree });
  }, []);

  /** Model/tool message — append to the current turn */
  const onAssistantMsg = useCallback((
    msg: IChatMessage,
    memory: IMessageBody | null,
  ) => {
    const tree = treeRef.current;
    if (!tree) return;

    appendToCurrentTurn(tree, msg, memory);
    msgNodeMap.current.set(msg._id, tree.currentTurnId || '');

    if (tree.currentTurnId) {
      tree.activeNodeId = tree.currentTurnId;
    }

    treeRef.current = { ...tree };
    setChatTree({ ...tree });
  }, []);

  /** Streaming update */
  const onAssistantMsgUpdate = useCallback((msgId: string, msg: IChatMessage) => {
    const tree = treeRef.current;
    if (!tree) return;

    updateTurnMsgRef(tree, msgId, msg);

    treeRef.current = { ...tree };
    setChatTree({ ...tree });
  }, []);

  /** Tool result (triggered via memory push callback) */
  const onToolResult = useCallback((_msg: IChatMessage | null, memory: IMessageBody) => {
    const tree = treeRef.current;
    if (!tree) return;

    // Assign a UUID when memory.key is missing so serializeTree does not drop the entry
    if (memory.key == null) {
      memory.key = uuid();
    }

    appendToCurrentTurn(tree, null, memory);

    treeRef.current = { ...tree };
    setChatTree({ ...tree });
  }, []);

  /** Turn complete — append placeholder */
  const onTurnComplete = useCallback(() => {
    const tree = treeRef.current;
    if (!tree) return;

    finishTurn(tree);

    treeRef.current = { ...tree };
    setChatTree({ ...tree });
  }, []);

  /** Switch branch */
  const switchBranch = useCallback((nodeId: string) => {
    const tree = treeRef.current;
    const plugin = getPlugin();
    if (!tree || !plugin) return;
    try {
      plugin.stop();
    } catch (e) {
      console.log(e);
    }
    const path = getPathToRoot(tree, nodeId);
    plugin.setMemory(rebuildMemoryFromPath(path));
    const msgs = rebuildMessagesFromPath(path);
    resetList(msgs);

    tree.activeNodeId = nodeId;
    tree.currentTurnId = null;
    treeRef.current = { ...tree };
    setChatTree({ ...tree });
  }, [resetList, getPlugin]);

  /** Fork a new branch at the given message/node */
  const forkBranch = useCallback((nodeId: string) => {
    const tree = treeRef.current;
    const plugin = getPlugin();
    if (!tree || !plugin || !nodeId) return;
    try {
      plugin.stop();
    } catch (e) {
      console.log(e);
    }
    const placeholderId = forkAtTurn(tree, nodeId);
    if (!placeholderId) return;

    const path = getPathToRoot(tree, placeholderId);
    plugin.setMemory(rebuildMemoryFromPath(path));
    const msgs = rebuildMessagesFromPath(path);
    resetList(msgs);

    tree.activeNodeId = placeholderId;
    tree.currentTurnId = null;
    treeRef.current = { ...tree };
    setChatTree({ ...tree });
  }, [resetList, getPlugin]);

  const clearTree = useCallback((conversationId: string) => {
    return initTree(conversationId);
  }, [initTree]);

  /** Restore tree from stored snapshot + messages/memory arrays */
  const restoreTree = useCallback((
    snapshot: IChatTreeSnapshot,
    messages: IChatMessage[],
    memory: IMessageBody[],
  ) => {
    const tree = deserializeTree(snapshot, messages, memory);
    treeRef.current = tree;
    msgNodeMap.current.clear();
    for (const node of Object.values(tree.nodes)) {
      node.msgRefs.forEach(m => msgNodeMap.current.set(m._id, node.id));
    }
    setChatTree({ ...tree });

    // Sync linear view to the tree's active path
    const path = getPathToRoot(tree, tree.activeNodeId);
    resetList(rebuildMessagesFromPath(path));
    const plugin = getPlugin();
    if (plugin) {
      plugin.setMemory(rebuildMemoryFromPath(path));
    }

    return tree;
  }, [resetList, getPlugin]);

  const activePathIds = useCallback((): Set<string> => {
    if (!chatTree) return new Set<string>();
    return getActivePathIds(chatTree);
  }, [chatTree]);

  return {
    chatTree,
    setChatTree,
    initTree,
    initTreeFromMessages,
    onUserSend,
    onAssistantMsg,
    onAssistantMsgUpdate,
    onToolResult,
    onTurnComplete,
    switchBranch,
    forkBranch,
    clearTree,
    restoreTree,
    activePathIds,
    getNodeIdByMsgId: (msgId: string) => msgNodeMap.current.get(msgId),
  };
}