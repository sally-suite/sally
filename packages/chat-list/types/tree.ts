import { IChatMessage } from './message';
import { IMessageBody } from './chat';

/** Node kind */
export type TreeNodeKind =
  | 'root'         // conversation root, not shown in UI
  | 'turn'         // full turn (user + assistant + tool calls)
  | 'placeholder'; // pending input placeholder

export interface ITreeNode {
  id: string;
  kind: TreeNodeKind;
  parentId: string | null;
  children: string[];

  /** UI message list (chronological: user → assistant → tool_use → tool_result → ...) */
  msgRefs: IChatMessage[];

  /** LLM context entries (msgRefs items that participate in memory) */
  memoryRefs: IMessageBody[];

  /** Short label shown on the tree node */
  summary: string;

  createdAt: number;

  /** Render hint: node lies on the active path */
  isOnActivePath?: boolean;
}

export interface IChatTree {
  rootId: string;
  nodes: Record<string, ITreeNode>;

  /** Active cursor node */
  activeNodeId: string;

  /** Turn node currently being built (new messages append here) */
  currentTurnId: string | null;

  /** Conversation id */
  conversationId: string;
}

/** Path from leaf to root */
export type TreePath = ITreeNode[];

/** Skill extraction result */
export interface ISkillPath {
  nodes: TreePath;
  summary: string;
}

/** Serializable node snapshot (IDs only, no nested message objects) */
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

/** Serializable whole-tree snapshot */
export interface IChatTreeSnapshot {
  rootId: string;
  nodes: Record<string, ITreeNodeSnapshot>;
  activeNodeId: string;
  currentTurnId: string | null;
  conversationId: string;
  /** Snapshot was taken from tree view */
  viewMode: 'tree';
}