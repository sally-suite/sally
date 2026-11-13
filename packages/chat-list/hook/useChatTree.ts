import { useCallback, useRef, useState } from 'react';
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
  const [chatTree, setChatTree] = useState<IChatTree | null>(null);
  const treeRef = useRef<IChatTree | null>(null);
  const msgNodeMap = useRef<Map<string, string>>(new Map());

  const initTree = useCallback((conversationId: string) => {
    const tree = createTree(conversationId);
    treeRef.current = tree;
    msgNodeMap.current.clear();
    setChatTree({ ...tree });
    return tree;
  }, []);

  /** 从线性消息 + memory 构建初始树（线性→树形切换时用） */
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

  /** 用户发送消息 → 开始新回合 */
  const onUserSend = useCallback((msg: IChatMessage, memory: IMessageBody) => {
    const tree = treeRef.current;
    if (!tree) return;

    // 找到 parent：activeNode 如果是 placeholder，取其父；否则直接用 activeNode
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

  /** 模型/工具消息 → 追加到当前回合 */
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

  /** 流式更新 */
  const onAssistantMsgUpdate = useCallback((msgId: string, msg: IChatMessage) => {
    const tree = treeRef.current;
    if (!tree) return;

    updateTurnMsgRef(tree, msgId, msg);

    treeRef.current = { ...tree };
    setChatTree({ ...tree });
  }, []);

  /** 工具结果（通过 memory push 回调触发） */
  const onToolResult = useCallback((_msg: IChatMessage | null, memory: IMessageBody) => {
    const tree = treeRef.current;
    if (!tree) return;

    // 为没有 key 的 memory 条目分配 UUID，确保序列化时不被丢弃
    // (serializeTree 会通过 filter(Boolean) 过滤掉 key 为 undefined/null 的条目)
    if (memory.key == null) {
      memory.key = uuid();
    }

    appendToCurrentTurn(tree, null, memory);

    treeRef.current = { ...tree };
    setChatTree({ ...tree });
  }, []);

  /** 回合完成，追加 placeholder */
  const onTurnComplete = useCallback(() => {
    const tree = treeRef.current;
    if (!tree) return;

    finishTurn(tree);

    treeRef.current = { ...tree };
    setChatTree({ ...tree });
  }, []);

  /** 切换分支 */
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

  /** 在指定消息/节点处分叉出一个新分支 */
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

  /** 从存储快照 + 消息/记忆数组恢复树 */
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

    // 同步线性视图到树当前活跃路径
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