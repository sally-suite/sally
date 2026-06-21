import { IChatMessage } from './message';
import { IMessageBody } from './chat';

/** 节点类型 */
export type TreeNodeKind =
  | 'root'         // 会话起点，不可见
  | 'turn'         // 一个完整的交互回合（用户消息 + 模型回复 + 工具调用）
  | 'placeholder'; // 待输入的虚节点

export interface ITreeNode {
  id: string;
  kind: TreeNodeKind;
  parentId: string | null;
  children: string[];

  /** UI 层消息列表（按时间顺序，user → assistant → tool_use → tool_result → assistant...） */
  msgRefs: IChatMessage[];

  /** LLM 上下文条目列表（对应 msgRefs 中有 memory 的部分） */
  memoryRefs: IMessageBody[];

  /** 节点摘要，显示在树中 */
  summary: string;

  createdAt: number;

  /** 渲染辅助：是否是当前活跃路径上的节点 */
  isOnActivePath?: boolean;
}

export interface IChatTree {
  rootId: string;
  nodes: Record<string, ITreeNode>;

  /** 当前光标 */
  activeNodeId: string;

  /** 当前正在构建的回合节点 id（有新消息来时追加到这个节点） */
  currentTurnId: string | null;

  /** 当前会话 ID */
  conversationId: string;
}

/** 从叶节点到根的完整路径 */
export type TreePath = ITreeNode[];

/** skill 提取结果 */
export interface ISkillPath {
  nodes: TreePath;
  summary: string;
}

/** 可序列化的节点快照（用 ID 引用消息/记忆，避免完整对象嵌套） */
export interface ITreeNodeSnapshot {
  id: string;
  kind: TreeNodeKind;
  parentId: string | null;
  children: string[];
  msgIds: string[];
  memoryKeys: (string | number)[];
  summary: string;
  createdAt: number;
}

/** 可序列化的整棵树快照 */
export interface IChatTreeSnapshot {
  rootId: string;
  nodes: Record<string, ITreeNodeSnapshot>;
  activeNodeId: string;
  currentTurnId: string | null;
  conversationId: string;
  /** 标记此快照来自树形视图 */
  viewMode: 'tree';
}
