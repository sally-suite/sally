import { IChatTree, ITreeNode, TreePath, IChatTreeSnapshot, ITreeNodeSnapshot } from '../types/tree';
import { IChatMessage } from '../types/message';
import { IMessageBody } from '../types/chat';
import { uuid } from '../utils';

/** 创建空树 */
export function createTree(conversationId: string): IChatTree {
  const rootId = uuid();
  const tree: IChatTree = {
    rootId,
    nodes: {
      [rootId]: {
        id: rootId,
        kind: 'root',
        parentId: null,
        children: [],
        msgRefs: [],
        memoryRefs: [],
        summary: '',
        createdAt: Date.now(),
      },
    },
    activeNodeId: rootId,
    currentTurnId: null,
    conversationId,
  };
  // 第一个 placeholder 挂在 root 下
  appendPlaceholder(tree, rootId);
  return tree;
}

/** 开始新回合：创建 turn 节点（消费 placeholder，在其位置插入 turn） */
export function startTurn(
  tree: IChatTree,
  parentId: string,
  userMsg: IChatMessage,
  userMemory: IMessageBody,
): string {
  const node: ITreeNode = {
    id: userMsg._id,
    kind: 'turn',
    parentId,
    children: [],
    msgRefs: [userMsg],
    memoryRefs: [userMemory],
    summary: typeof userMsg.content === 'string'
      ? userMsg.content.substring(0, 60)
      : '',
    createdAt: Date.now(),
  };

  // 替换父节点的第一个 placeholder 子节点引用
  const parent = tree.nodes[parentId];
  if (parent) {
    const placeholderIdx = parent.children.findIndex(cid => tree.nodes[cid]?.kind === 'placeholder');
    if (placeholderIdx >= 0) {
      parent.children[placeholderIdx] = node.id;
    } else {
      parent.children.push(node.id);
    }
  }

  tree.nodes[node.id] = node;
  tree.activeNodeId = node.id;
  tree.currentTurnId = node.id;
  return node.id;
}

/** 向当前 turn 追加一条消息 */
export function appendToCurrentTurn(
  tree: IChatTree,
  msg: IChatMessage | null,
  memory: IMessageBody | null,
): void {
  if (!tree.currentTurnId) return;
  const node = tree.nodes[tree.currentTurnId];
  if (!node || node.kind !== 'turn') return;

  if (msg) {
    node.msgRefs.push(msg);
    // 更新 summary 为最新的 assistant 内容摘要
    if (msg.role === 'assistant') {
      const content = typeof msg.content === 'string' ? msg.content : '';
      const userSummary = typeof node.msgRefs[0]?.content === 'string'
        ? node.msgRefs[0].content.substring(0, 30)
        : '';
      const replySummary = content.substring(0, 80);
      node.summary = userSummary
        ? `${userSummary} → ${replySummary}${content.length > 80 ? '…' : ''}`
        : replySummary || node.summary;
    }
  }
  if (memory) {
    node.memoryRefs.push(memory);
  }
}

/** 结束当前回合，追加 placeholder */
export function finishTurn(tree: IChatTree): string {
  if (!tree.currentTurnId) return '';
  const turnNode = tree.nodes[tree.currentTurnId];
  if (!turnNode) return '';

  return appendPlaceholder(tree, turnNode.id);
}

/** 追加 placeholder 到指定节点下 */
export function appendPlaceholder(tree: IChatTree, parentId: string): string {
  const id = uuid();
  tree.nodes[id] = {
    id,
    kind: 'placeholder',
    parentId,
    children: [],
    msgRefs: [],
    memoryRefs: [],
    summary: '',
    createdAt: Date.now(),
  };
  tree.nodes[parentId].children.push(id);
  tree.activeNodeId = id;
  tree.currentTurnId = null;
  return id;
}

/** 在指定节点处分叉：返回可作为新分支起点的 placeholder 节点 id */
export function forkAtTurn(tree: IChatTree, nodeId: string): string {
  const node = tree.nodes[nodeId];
  if (!node) return '';

  // placeholder 本身就是可输入的分支点，直接复用
  if (node.kind === 'placeholder') return node.id;

  // turn 节点：若已有 placeholder 子节点则复用，否则追加一个
  const existingPlaceholder = node.children.find(cid => tree.nodes[cid]?.kind === 'placeholder');
  if (existingPlaceholder) return existingPlaceholder;

  return appendPlaceholder(tree, node.id);
}

/** 更新已有节点的 msgRefs（流式更新用） */
export function updateTurnMsgRef(
  tree: IChatTree,
  msgId: string,
  updatedMsg: IChatMessage,
): void {
  if (!tree.currentTurnId) return;
  const node = tree.nodes[tree.currentTurnId];
  if (!node || node.kind !== 'turn') return;

  const idx = node.msgRefs.findIndex(m => m._id === msgId);
  if (idx >= 0) {
    node.msgRefs[idx] = updatedMsg;
    // 更新 summary
    if (updatedMsg.role === 'assistant') {
      const content = typeof updatedMsg.content === 'string' ? updatedMsg.content : '';
      const userSummary = typeof node.msgRefs[0]?.content === 'string'
        ? node.msgRefs[0].content.substring(0, 30)
        : '';
      const replySummary = content.substring(0, 80);
      node.summary = userSummary
        ? `${userSummary} → ${replySummary}${content.length > 80 ? '…' : ''}`
        : replySummary || node.summary;
    }
  }
}

/** 从某节点向上回溯 */
export function getPathToRoot(tree: IChatTree, nodeId: string): TreePath {
  const path: ITreeNode[] = [];
  let id: string | null = nodeId;
  while (id && tree.nodes[id]) {
    path.unshift(tree.nodes[id]);
    id = tree.nodes[id].parentId;
  }
  return path;
}

/** 从路径重建 plugin.memory */
export function rebuildMemoryFromPath(path: TreePath): IMessageBody[] {
  return path
    .filter(n => n.kind !== 'root' && n.kind !== 'placeholder')
    .flatMap(n => n.memoryRefs);
}

/** 从路径重建 messages 列表 */
export function rebuildMessagesFromPath(path: TreePath): IChatMessage[] {
  return path
    .filter(n => n.kind !== 'root' && n.kind !== 'placeholder')
    .flatMap(n => n.msgRefs);
}

/**
 * 从现有的线性消息 + memory 数组构建初始树。
 * 按用户消息边界分组为多个 turn，用于线性→树形切换时迁移数据。
 */
export function buildTreeFromMessages(
  conversationId: string,
  messages: IChatMessage[],
  memory: IMessageBody[],
): IChatTree {
  const rootId = uuid();
  const nodes: Record<string, ITreeNode> = {};

  nodes[rootId] = {
    id: rootId,
    kind: 'root',
    parentId: null,
    children: [],
    msgRefs: [],
    memoryRefs: [],
    summary: '',
    createdAt: Date.now(),
  };

  // 按用户消息分组：每组 = userMsg + 后续的非 user 消息
  const turns: { id: string; msgs: IChatMessage[] }[] = [];
  let current: IChatMessage[] = [];
  for (const m of messages) {
    if (m.role === 'user' && current.length > 0) {
      turns.push({ id: uuid(), msgs: current });
      current = [];
    }
    current.push(m);
  }
  if (current.length > 0) {
    turns.push({ id: uuid(), msgs: current });
  }

  // 按 key 将 memory 分配到对应消息所属的 turn
  const memMap = new Map<string, IMessageBody[]>();
  for (const turn of turns) {
    const msgIds = new Set(turn.msgs.map(m => m._id));
    const mems = memory.filter(m => m.key != null && msgIds.has(String(m.key)));
    memMap.set(turn.id, mems);
  }

  // 创建 turn 节点
  let prevId = rootId;
  for (let i = 0; i < turns.length; i++) {
    const turn = turns[i];
    const userMsg = turn.msgs.find(m => m.role === 'user');
    const assistantMsg = turn.msgs.find(m => m.role === 'assistant' && m.type === 'text');
    const summary = typeof userMsg?.content === 'string'
      ? (assistantMsg && typeof assistantMsg.content === 'string'
        ? `${userMsg.content.substring(0, 25)} → ${assistantMsg.content.substring(0, 50)}`
        : userMsg.content.substring(0, 60))
      : '';

    const node: ITreeNode = {
      id: turn.id,
      kind: 'turn',
      parentId: prevId,
      children: [],
      msgRefs: turn.msgs,
      memoryRefs: memMap.get(turn.id) || [],
      summary,
      createdAt: Date.now(),
    };
    nodes[turn.id] = node;
    nodes[prevId].children.push(turn.id);
    prevId = turn.id;
  }

  // 最后一个 turn 后面追加 placeholder
  const placeholderId = uuid();
  nodes[placeholderId] = {
    id: placeholderId,
    kind: 'placeholder',
    parentId: prevId,
    children: [],
    msgRefs: [],
    memoryRefs: [],
    summary: '',
    createdAt: Date.now(),
  };
  nodes[prevId].children.push(placeholderId);

  return {
    rootId,
    nodes,
    activeNodeId: placeholderId,
    currentTurnId: null,
    conversationId,
  };
}

/** 活跃路径 id 集合 */
export function getActivePathIds(tree: IChatTree): Set<string> {
  const ids = new Set<string>();
  const path = getPathToRoot(tree, tree.activeNodeId);
  path.forEach(n => ids.add(n.id));
  return ids;
}

/** 将运行时树序列化为存储快照（消息/记忆使用 ID 引用，避免完整对象嵌套） */
export function serializeTree(tree: IChatTree): IChatTreeSnapshot {
  const nodes: Record<string, ITreeNodeSnapshot> = {};
  for (const [id, node] of Object.entries(tree.nodes)) {
    nodes[id] = {
      id: node.id,
      kind: node.kind,
      parentId: node.parentId,
      children: [...node.children],
      msgIds: node.msgRefs.map(m => m._id),
      memoryKeys: node.memoryRefs.map(m => m.key).filter(Boolean) as (string | number)[],
      summary: node.summary,
      createdAt: node.createdAt,
    };
  }
  return {
    rootId: tree.rootId,
    nodes,
    activeNodeId: tree.activeNodeId,
    currentTurnId: tree.currentTurnId,
    conversationId: tree.conversationId,
    viewMode: 'tree',
  };
}

/** 从快照 + 完整消息/记忆数组重建运行时树 */
export function deserializeTree(
  snapshot: IChatTreeSnapshot,
  messages: IChatMessage[],
  memory: IMessageBody[],
): IChatTree {
  const msgMap = new Map<string, IChatMessage>();
  messages.forEach(m => msgMap.set(m._id, m));

  const memMap = new Map<string | number, IMessageBody>();
  memory.forEach(m => { if (m.key != null) memMap.set(m.key, m); });

  const nodes: Record<string, ITreeNode> = {};
  for (const [id, snap] of Object.entries(snapshot.nodes)) {
    nodes[id] = {
      id: snap.id,
      kind: snap.kind,
      parentId: snap.parentId,
      children: [...snap.children],
      msgRefs: snap.msgIds.map(mid => msgMap.get(mid)).filter(Boolean) as IChatMessage[],
      memoryRefs: snap.memoryKeys.map(k => memMap.get(k)).filter(Boolean) as IMessageBody[],
      summary: snap.summary,
      createdAt: snap.createdAt,
    };
  }

  return {
    rootId: snapshot.rootId,
    nodes,
    activeNodeId: snapshot.activeNodeId,
    currentTurnId: snapshot.currentTurnId,
    conversationId: snapshot.conversationId,
  };
}

/** 提取 skill 路径为 markdown */
export function serializePathAsSkill(path: TreePath): string {
  return path
    .filter(n => n.kind === 'turn')
    .map((n, i) => {
      const lines = n.msgRefs.map(m => {
        const role = m.role === 'user' ? '**用户**' :
          m.type === 'tool' ? '**工具**' : '**模型**';
        const text = typeof m.content === 'string' ? m.content : '[card]';
        return `${role}: ${text.substring(0, 200)}`;
      });
      return `### 回合 ${i + 1}\n\n${lines.join('\n\n')}`;
    }).join('\n\n---\n\n');
}