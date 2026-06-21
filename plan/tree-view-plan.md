# 树形聊天 UI 改造技术方案

> 基于现有 `ChatPluginBase` / `ChatContext` / `MessageList` 代码库，在**完全兼容现有线性视图**的前提下，新增横向树形视图，两种视图可随时切换。

---

## 一、现状分析与改造边界

### 现有数据流

```
用户输入
  └─ ChatContext.sendMsg(IChatMessage)
       └─ ChatPluginBase.onReceive / chat()
            ├─ plugin.memory: IMessageBody[]   ← LLM 上下文（线性数组）
            └─ ChatState.messages: IChatMessage[] ← UI 渲染列表（线性数组）
```

**核心矛盾**：`plugin.memory` 和 `ChatState.messages` 都是线性数组，树形需要在它们之上增加一层"分支索引"，但**不能破坏**现有数组语义（避免大规模重构）。

### 改造原则

| 原则 | 落地方式 |
|------|----------|
| 不改现有类型文件 | 新增 `ITreeNode`、`ChatTreeStore` 类型，平行存在 |
| 不改 plugin.memory 结构 | 切换分支时重建 memory 数组，而非修改数组结构 |
| 不改 ChatPluginBase 核心循环 | 只在 `sendMsg` 入口和 `appendMsg/updateMsg` 出口做钩子 |
| 兼容所有现有 MessageType | 树节点的 `payload` 直接引用 `IChatMessage` |

---

## 二、数据结构设计

### 2.1 新增类型（新建 `chat-list/types/tree.ts`）

```typescript
// chat-list/types/tree.ts

import { IChatMessage } from './message';
import { IMessageBody } from './chat';

/** 节点类型：与现有 IChatMessage 的 role/type 对应 */
export type TreeNodeKind =
  | 'root'         // 会话起点，无内容
  | 'user'         // 用户消息
  | 'tool_use'     // 工具调用（tool type）
  | 'tool_result'  // 工具结果
  | 'assistant'    // 模型响应
  | 'placeholder'; // 待输入的虚节点

export interface ITreeNode {
  id: string;                    // 唯一 id，与 IChatMessage._id 保持一致
  kind: TreeNodeKind;
  parentId: string | null;
  children: string[];            // 子节点 id 列表（有序）
  
  /** 指向 ChatState.messages 中对应的消息（placeholder 时为 null） */
  msgRef: IChatMessage | null;
  
  /** 指向 plugin.memory 中对应的条目索引（用于重建上下文） */
  memoryRef: IMessageBody | null;
  
  createdAt: number;
  
  /** 该节点是否是当前活跃路径上的节点（渲染用） */
  isOnActivePath?: boolean;
}

export interface IChatTree {
  rootId: string;
  nodes: Record<string, ITreeNode>;
  
  /** 当前光标：用户选中的节点，发消息从此处分叉 */
  activeNodeId: string;
  
  /** 当前会话 ID（对应 plugin.conversationId） */
  conversationId: string;
}

/** 从叶节点到根的完整路径 */
export type TreePath = ITreeNode[];

/** skill 提取结果 */
export interface ISkillPath {
  nodes: TreePath;
  summary: string;  // 将路径序列化为 markdown
}
```

### 2.2 树操作工具函数（新建 `chat-list/utils/tree.ts`）

```typescript
// chat-list/utils/tree.ts

import { IChatTree, ITreeNode, TreeNodeKind, TreePath } from '../types/tree';
import { IChatMessage } from '../types/message';
import { IMessageBody } from '../types/chat';
import { uuid } from '../utils';

/** 创建空树 */
export function createTree(conversationId: string): IChatTree {
  const rootId = uuid();
  const root: ITreeNode = {
    id: rootId, kind: 'root', parentId: null, children: [],
    msgRef: null, memoryRef: null, createdAt: Date.now(),
  };
  const placeholderId = uuid();
  const placeholder: ITreeNode = {
    id: placeholderId, kind: 'placeholder', parentId: rootId, children: [],
    msgRef: null, memoryRef: null, createdAt: Date.now(),
  };
  root.children.push(placeholderId);
  return {
    rootId,
    nodes: { [rootId]: root, [placeholderId]: placeholder },
    activeNodeId: placeholderId,
    conversationId,
  };
}

/** 向树中追加节点，返回新节点 id */
export function appendNode(
  tree: IChatTree,
  parentId: string,
  kind: TreeNodeKind,
  msg: IChatMessage | null,
  memory: IMessageBody | null,
): string {
  const id = msg?._id || uuid();
  const node: ITreeNode = {
    id, kind, parentId, children: [],
    msgRef: msg, memoryRef: memory, createdAt: Date.now(),
  };
  tree.nodes[id] = node;
  tree.nodes[parentId].children.push(id);
  return id;
}

/** 消费 placeholder：将其替换为真实用户节点（不改 id，仅修改字段） */
export function consumePlaceholder(
  tree: IChatTree,
  placeholderId: string,
  msg: IChatMessage,
  memory: IMessageBody,
): void {
  const node = tree.nodes[placeholderId];
  node.kind = 'user';
  node.msgRef = msg;
  node.memoryRef = memory;
}

/** 在某节点后自动追加 placeholder 子节点 */
export function appendPlaceholder(tree: IChatTree, parentId: string): string {
  const id = uuid();
  tree.nodes[id] = {
    id, kind: 'placeholder', parentId, children: [],
    msgRef: null, memoryRef: null, createdAt: Date.now(),
  };
  tree.nodes[parentId].children.push(id);
  tree.activeNodeId = id;
  return id;
}

/** 从某节点向上回溯，返回从根到该节点的路径 */
export function getPathToRoot(tree: IChatTree, nodeId: string): TreePath {
  const path: ITreeNode[] = [];
  let id: string | null = nodeId;
  while (id && tree.nodes[id]) {
    path.unshift(tree.nodes[id]);
    id = tree.nodes[id].parentId;
  }
  return path;
}

/** 
 * 核心：从某节点的路径重建 plugin.memory（线性数组）
 * 供切换分支时调用 
 */
export function rebuildMemoryFromPath(path: TreePath): IMessageBody[] {
  return path
    .filter(n => n.kind !== 'root' && n.kind !== 'placeholder' && n.memoryRef)
    .map(n => n.memoryRef!);
}

/**
 * 从某节点的路径重建 messages 列表（用于线性视图展示当前分支）
 */
export function rebuildMessagesFromPath(path: TreePath): IChatMessage[] {
  return path
    .filter(n => n.msgRef)
    .map(n => n.msgRef!);
}

/** 获取当前活跃路径上所有节点 id 的 Set（用于高亮） */
export function getActivePathIds(tree: IChatTree): Set<string> {
  const ids = new Set<string>();
  const path = getPathToRoot(tree, tree.activeNodeId);
  path.forEach(n => ids.add(n.id));
  return ids;
}

/** 提取 skill 路径为 markdown */
export function serializePathAsSkill(path: TreePath): string {
  const steps = path.filter(n => n.kind !== 'root' && n.kind !== 'placeholder');
  return steps.map((n, i) => {
    const role = n.kind === 'user' ? '**用户**' : n.kind === 'tool_use' ? '**工具调用**' : '**模型**';
    const content = typeof n.msgRef?.content === 'string'
      ? n.msgRef.content
      : JSON.stringify(n.msgRef?.content);
    return `### 步骤 ${i + 1} · ${role}\n\n${content}`;
  }).join('\n\n---\n\n');
}
```

---

## 三、状态层改造

### 3.1 扩展 ChatState（`chat-list/types/plugin.tsx` 末尾追加）

```typescript
// 在 ChatState 类型末尾追加以下字段，不修改现有字段：

export type ChatState = {
  // ... 现有所有字段保持不变 ...

  // ─── 树形视图新增字段 ───────────────────────────────
  /** 当前会话的树结构（undefined 表示尚未启用树模式） */
  chatTree?: IChatTree;
  
  /** 切换到树模式时设置 */
  setChatTree?: (tree: IChatTree) => void;
  
  /** 当前视图模式 */
  viewMode?: 'linear' | 'tree';
  setViewMode?: (mode: 'linear' | 'tree') => void;
  
  /** 点击树节点，切换活跃分支 */
  switchBranch?: (nodeId: string) => void;
};
```

### 3.2 useChatTree Hook（新建 `chat-list/hook/useChatTree.ts`）

这是**最核心的新增逻辑**，把树操作与现有 ChatContext 桥接起来：

```typescript
// chat-list/hook/useChatTree.ts

import { useCallback, useRef, useState } from 'react';
import {
  createTree, appendNode, appendPlaceholder,
  consumePlaceholder, getPathToRoot,
  rebuildMemoryFromPath, rebuildMessagesFromPath,
  getActivePathIds
} from '../utils/tree';
import { IChatTree } from '../types/tree';
import { IChatMessage } from '../types/message';
import { IMessageBody } from '../types/chat';

export function useChatTree(options: {
  resetList: (msgs: IChatMessage[]) => void;
  getPlugin: () => { memory: IMessageBody[]; conversationId: string } | null;
}) {
  const { resetList, getPlugin } = options;
  const [chatTree, setChatTree] = useState<IChatTree | null>(null);
  const treeRef = useRef<IChatTree | null>(null);  // 同步引用，避免闭包问题

  /** 初始化树（新对话时调用） */
  const initTree = useCallback((conversationId: string) => {
    const tree = createTree(conversationId);
    treeRef.current = tree;
    setChatTree({ ...tree });
    return tree;
  }, []);

  /**
   * 用户发送消息时调用（在现有 sendMsg 之前）
   * 将 placeholder 升级为 user 节点
   */
  const onUserSend = useCallback((msg: IChatMessage, memory: IMessageBody) => {
    const tree = treeRef.current;
    if (!tree) return;
    const activeId = tree.activeNodeId;
    const activeNode = tree.nodes[activeId];

    if (activeNode?.kind === 'placeholder') {
      consumePlaceholder(tree, activeId, msg, memory);
    } else {
      // 从当前活跃节点分叉，创建新 user 节点
      appendNode(tree, activeId, 'user', msg, memory);
    }
    treeRef.current = { ...tree };
    setChatTree({ ...tree });
  }, []);

  /**
   * 模型每追加/更新一条消息时调用（在现有 appendMsg/updateMsg 之后）
   */
  const onAssistantMsg = useCallback((
    msg: IChatMessage,
    memory: IMessageBody,
    kind: 'assistant' | 'tool_use' | 'tool_result' = 'assistant'
  ) => {
    const tree = treeRef.current;
    if (!tree) return;

    // 找到当前最新的非 placeholder 节点作为父节点
    const lastRealNodeId = findLastRealNode(tree, tree.activeNodeId);
    const nodeId = appendNode(tree, lastRealNodeId, kind, msg, memory);

    // assistant 消息完成后自动追加 placeholder
    if (kind === 'assistant') {
      appendPlaceholder(tree, nodeId);
    }

    tree.activeNodeId = nodeId;
    treeRef.current = { ...tree };
    setChatTree({ ...tree });
  }, []);

  /**
   * 用户点击树节点，切换到该分支
   * 自动重建 plugin.memory 和 messages 列表
   */
  const switchBranch = useCallback((nodeId: string) => {
    const tree = treeRef.current;
    const plugin = getPlugin();
    if (!tree || !plugin) return;

    const path = getPathToRoot(tree, nodeId);
    
    // 重建 memory（让 LLM 看到正确的历史上下文）
    plugin.memory = rebuildMemoryFromPath(path);
    
    // 重建 messages（线性视图展示当前分支）
    const msgs = rebuildMessagesFromPath(path);
    resetList(msgs);

    tree.activeNodeId = nodeId;
    treeRef.current = { ...tree };
    setChatTree({ ...tree });
  }, [resetList, getPlugin]);

  /** 清空树（新对话时） */
  const clearTree = useCallback((conversationId: string) => {
    return initTree(conversationId);
  }, [initTree]);

  return {
    chatTree,
    setChatTree,
    initTree,
    onUserSend,
    onAssistantMsg,
    switchBranch,
    clearTree,
    getActivePathIds: () => chatTree ? getActivePathIds(chatTree) : new Set<string>(),
  };
}

/** 找到活跃路径上最后一个非 placeholder 的真实节点 */
function findLastRealNode(tree: IChatTree, fromId: string): string {
  let id = fromId;
  while (tree.nodes[id]?.kind === 'placeholder') {
    id = tree.nodes[id].parentId || id;
  }
  return id;
}
```

### 3.3 接入 chatContext（`store/chatContext.tsx` 修改）

```typescript
// 在现有 chatContext 的 Provider 中，找到 sendMsg、appendMsg、updateMsg、newChat
// 用 useChatTree 做包装，其他代码完全不变

// ① 引入
import { useChatTree } from 'chat-list/hook/useChatTree';

// ② 在 Provider 组件内初始化
const {
  chatTree, initTree, onUserSend, onAssistantMsg,
  switchBranch, clearTree
} = useChatTree({
  resetList,                        // 现有的 resetList
  getPlugin: () => plugin,          // 当前 plugin 引用
});

// ③ 包装 sendMsg（在原始 sendMsg 调用前/后插入树更新）
const sendMsgWithTree = useCallback(async (msg: IChatMessage) => {
  if (chatTree) {
    const memEntry = { role: 'user', content: msg.content } as IMessageBody;
    onUserSend(msg, memEntry);
  }
  await originalSendMsg(msg);         // 调用原有逻辑，完全不变
}, [chatTree, onUserSend, originalSendMsg]);

// ④ 包装 appendMsg（模型消息入树）
const appendMsgWithTree = useCallback((msg: IChatMessage) => {
  originalAppendMsg(msg);             // 先走原有逻辑
  if (chatTree && msg.role === 'assistant') {
    const memEntry = { role: 'assistant', content: msg.content } as IMessageBody;
    onAssistantMsg(msg, memEntry, 'assistant');
  }
}, [chatTree, onAssistantMsg, originalAppendMsg]);

// ⑤ newChat 时重置树
const newChatWithTree = useCallback(() => {
  originalNewChat();
  if (chatTree) clearTree(plugin?.conversationId || uuid());
}, [chatTree, clearTree, originalNewChat]);

// ⑥ 把新字段注入 context value
const contextValue: ChatState = {
  // ... 原有所有字段 ...
  chatTree,
  setChatTree,
  viewMode,
  setViewMode,
  switchBranch,
  sendMsg: sendMsgWithTree,
  appendMsg: appendMsgWithTree,
  newChat: newChatWithTree,
};
```

---

## 四、UI 层：两种视图模式

### 4.1 视图切换按钮（新建 `chat-list/components/view-toggle/index.tsx`）

```tsx
// chat-list/components/view-toggle/index.tsx

import React from 'react';
import { LayoutList, GitFork } from 'lucide-react';
import useChatState from 'chat-list/hook/useChatState';
import { cn } from 'chat-list/lib/utils';

export default function ViewToggle() {
  const { viewMode, setViewMode } = useChatState();
  
  return (
    <div className="flex items-center gap-0.5 rounded-lg border border-gray-200 dark:border-slate-700 p-0.5">
      <button
        onClick={() => setViewMode('linear')}
        className={cn(
          'flex items-center gap-1 px-2 py-1 rounded-md text-xs transition-colors',
          viewMode === 'linear' || !viewMode
            ? 'bg-white dark:bg-slate-800 shadow-sm text-gray-800 dark:text-slate-100'
            : 'text-gray-400 hover:text-gray-600 dark:hover:text-slate-300'
        )}
        title="线性视图"
      >
        <LayoutList size={13} />
        <span className="hidden sm:inline">线性</span>
      </button>
      <button
        onClick={() => setViewMode('tree')}
        className={cn(
          'flex items-center gap-1 px-2 py-1 rounded-md text-xs transition-colors',
          viewMode === 'tree'
            ? 'bg-white dark:bg-slate-800 shadow-sm text-gray-800 dark:text-slate-100'
            : 'text-gray-400 hover:text-gray-600 dark:hover:text-slate-300'
        )}
        title="树形视图"
      >
        <GitFork size={13} />
        <span className="hidden sm:inline">树形</span>
      </button>
    </div>
  );
}
```

### 4.2 树形视图组件（新建 `chat-list/components/tree-view/index.tsx`）

```tsx
// chat-list/components/tree-view/index.tsx

import React, { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import { IChatTree, ITreeNode, TreeNodeKind } from 'chat-list/types/tree';
import { getActivePathIds, getPathToRoot, serializePathAsSkill } from 'chat-list/utils/tree';
import { cn } from 'chat-list/lib/utils';
import useChatState from 'chat-list/hook/useChatState';
import { Bookmark, ChevronRight } from 'lucide-react';

// ── 布局常量 ──────────────────────────────────────────────────────
const COL_W = 160;   // 每列宽度 px
const ROW_H = 72;    // 每行高度 px
const COL_GAD = 20;  // 列间距
const PAD = 24;      // 画布边距

// ── 节点颜色映射 ─────────────────────────────────────────────────
const KIND_STYLE: Record<TreeNodeKind, { label: string; cls: string; activeCls: string }> = {
  root:        { label: 'START',     cls: 'bg-gray-100 dark:bg-slate-800 border-gray-300 dark:border-slate-600 text-gray-600 dark:text-slate-300', activeCls: '' },
  user:        { label: 'USER',      cls: 'bg-blue-50  dark:bg-blue-950  border-blue-200 dark:border-blue-700 text-blue-800 dark:text-blue-200', activeCls: 'ring-2 ring-blue-400' },
  assistant:   { label: 'ASSISTANT', cls: 'bg-teal-50  dark:bg-teal-950  border-teal-200 dark:border-teal-700 text-teal-800 dark:text-teal-200', activeCls: 'ring-2 ring-teal-400' },
  tool_use:    { label: 'TOOL',      cls: 'bg-amber-50 dark:bg-amber-950 border-amber-200 dark:border-amber-700 text-amber-800 dark:text-amber-200', activeCls: 'ring-2 ring-amber-400' },
  tool_result: { label: 'RESULT',    cls: 'bg-orange-50 dark:bg-orange-950 border-orange-200 dark:border-orange-700 text-orange-700 dark:text-orange-200', activeCls: '' },
  placeholder: { label: 'INPUT',     cls: 'border-dashed border-gray-300 dark:border-slate-600 text-gray-400 dark:text-slate-500 bg-transparent', activeCls: 'ring-2 ring-purple-400' },
};

// ── 布局算法（列/行赋值）────────────────────────────────────────
interface LayoutPos { col: number; row: number }

function computeLayout(tree: IChatTree): Record<string, LayoutPos> {
  const pos: Record<string, LayoutPos> = {};
  let nextRow = 0;

  function traverse(id: string, col: number): number {
    const node = tree.nodes[id];
    if (!node) return nextRow;
    const startRow = nextRow;
    pos[id] = { col, row: startRow };
    nextRow++;
    for (const cid of node.children) traverse(cid, col + 1);
    if (node.children.length > 1) {
      const rows = node.children.map(c => pos[c]?.row ?? startRow);
      pos[id].row = (Math.min(...rows) + Math.max(...rows)) / 2;
    }
    return nextRow;
  }
  traverse(tree.rootId, 0);
  return pos;
}

// ── 主组件 ──────────────────────────────────────────────────────
interface TreeViewProps {
  className?: string;
}

export default function TreeView({ className }: TreeViewProps) {
  const { chatTree, switchBranch } = useChatState();
  const canvasRef = useRef<HTMLDivElement>(null);
  const [showSkill, setShowSkill] = useState(false);
  const [skillText, setSkillText] = useState('');

  const layout = useMemo(() =>
    chatTree ? computeLayout(chatTree) : {},
    [chatTree]
  );

  const activePathIds = useMemo(() =>
    chatTree ? getActivePathIds(chatTree) : new Set<string>(),
    [chatTree]
  );

  const handleNodeClick = useCallback((nodeId: string) => {
    switchBranch?.(nodeId);
  }, [switchBranch]);

  const handleExtractSkill = () => {
    if (!chatTree) return;
    const path = getPathToRoot(chatTree, chatTree.activeNodeId);
    setSkillText(serializePathAsSkill(path));
    setShowSkill(true);
  };

  if (!chatTree) {
    return (
      <div className="flex items-center justify-center h-full text-gray-400 text-sm">
        开始对话后，树形结构将在此显示
      </div>
    );
  }

  // 计算画布尺寸
  const maxCol = Math.max(...Object.values(layout).map(p => p.col));
  const maxRow = Math.max(...Object.values(layout).map(p => p.row));
  const canvasW = (maxCol + 1) * (COL_W + COL_GAD) + PAD * 2;
  const canvasH = (maxRow + 1) * ROW_H + PAD * 2;

  return (
    <div className={cn('flex flex-col h-full', className)}>
      {/* 工具栏 */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100 dark:border-slate-800 shrink-0">
        <span className="text-xs text-gray-400 dark:text-slate-500">
          {Object.keys(chatTree.nodes).length} 个节点 · 点击节点切换分支
        </span>
        <button
          onClick={handleExtractSkill}
          className="flex items-center gap-1 text-xs text-gray-500 dark:text-slate-400 hover:text-gray-800 dark:hover:text-slate-200 transition-colors"
        >
          <Bookmark size={12} />
          提取 Skill
        </button>
      </div>

      {/* 树画布 */}
      <div className="flex-1 overflow-auto">
        <div
          ref={canvasRef}
          className="relative"
          style={{ width: canvasW, height: canvasH }}
        >
          {/* SVG 连线层 */}
          <svg
            className="absolute inset-0 pointer-events-none overflow-visible"
            width={canvasW}
            height={canvasH}
          >
            {Object.values(chatTree.nodes).map(node =>
              node.children.map(childId => {
                const p = layout[node.id];
                const c = layout[childId];
                if (!p || !c) return null;
                const x1 = PAD + p.col * (COL_W + COL_GAD) + COL_W;
                const y1 = PAD + p.row * ROW_H + 22;
                const x2 = PAD + c.col * (COL_W + COL_GAD);
                const y2 = PAD + c.row * ROW_H + 22;
                const mx = (x1 + x2) / 2;
                const isActive = activePathIds.has(node.id) && activePathIds.has(childId);
                return (
                  <path
                    key={`${node.id}-${childId}`}
                    d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`}
                    fill="none"
                    stroke={isActive ? '#1D9E75' : '#d1d5db'}
                    strokeWidth={isActive ? 1.5 : 0.8}
                    strokeDasharray={chatTree.nodes[childId]?.kind === 'placeholder' ? '4 3' : 'none'}
                    className="dark:stroke-slate-600"
                  />
                );
              })
            )}
          </svg>

          {/* 节点层 */}
          {Object.values(chatTree.nodes).map(node => {
            const p = layout[node.id];
            if (!p) return null;
            const x = PAD + p.col * (COL_W + COL_GAD);
            const y = PAD + p.row * ROW_H;
            const isActive = node.id === chatTree.activeNodeId;
            const isOnPath = activePathIds.has(node.id);
            const style = KIND_STYLE[node.kind];
            const content = typeof node.msgRef?.content === 'string'
              ? node.msgRef.content
              : node.kind === 'placeholder' ? '— 点击继续 —' : '(card)';

            return (
              <div
                key={node.id}
                className={cn(
                  'absolute cursor-pointer select-none transition-all duration-150',
                  'hover:-translate-y-0.5'
                )}
                style={{ left: x, top: y, width: COL_W }}
                onClick={() => handleNodeClick(node.id)}
              >
                <div className={cn(
                  'rounded-lg border px-2.5 py-2 text-xs',
                  style.cls,
                  isActive && style.activeCls,
                  !isOnPath && !isActive && 'opacity-60',
                )}>
                  <div className="font-semibold text-[10px] tracking-wide mb-0.5 opacity-60">
                    {style.label}
                  </div>
                  <div className="truncate leading-snug">
                    {content.substring(0, 48)}{content.length > 48 ? '…' : ''}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Skill 弹窗 */}
      {showSkill && (
        <div
          className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center"
          onClick={() => setShowSkill(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-xl border border-gray-200 dark:border-slate-700 p-5 w-[480px] max-h-[70vh] flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-medium">Skill 路径</h3>
              <button onClick={() => setShowSkill(false)} className="text-gray-400 hover:text-gray-700 text-xs">关闭</button>
            </div>
            <pre className="flex-1 overflow-auto text-xs whitespace-pre-wrap text-gray-700 dark:text-slate-300 bg-gray-50 dark:bg-slate-800 rounded-lg p-3 font-mono">
              {skillText}
            </pre>
            <button
              className="mt-3 text-xs border border-gray-200 dark:border-slate-700 rounded-lg py-2 hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors"
              onClick={() => navigator.clipboard.writeText(skillText)}
            >
              复制到剪贴板
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
```

### 4.3 改造主界面 `App`（`1781921977569_index.tsx`）

在现有 `App` 中，**仅需改动两处**：

```tsx
// ① 在 hasMessages 分支的消息区域增加视图切换
import ViewToggle from 'chat-list/components/view-toggle';
import TreeView from 'chat-list/components/tree-view';

// ② 改造"有消息时"的布局（原 MessageList 部分）：

{hasMessages && (
  <>
    {/* 视图切换 Tab 条（只在有消息时显示） */}
    <div className="flex items-center justify-end px-3 py-1 border-b border-gray-100 dark:border-slate-800 shrink-0">
      <ViewToggle />
    </div>

    {/* 根据 viewMode 渲染不同视图 */}
    {(viewMode === 'tree') ? (
      <TreeView className="flex-1" />
    ) : (
      <MessageList
        className="flex-1 flex flex-col overflow-auto"
        messages={messages}
        renderMessageContent={renderMessageContent}
      />
    )}

    {/* Composer 保持不变 */}
    <TaskProgressBar />
    <div>
      <Composer { /* 完全不变 */ } />
      <p className="text-xs text-gray-400 dark:text-slate-500 text-center py-1">AI-generated, for reference only</p>
    </div>
  </>
)}
```

---

## 五、Message 组件改造：支持从任意消息发起分支

现有 `Message` 组件已有"编辑后重发"逻辑（`onSend` 方法），需要把"从此处分叉"的功能接入：

```tsx
// 在 Message 组件的 useChatState 调用中新增
const { chatTree, switchBranch, viewMode } = useChatState();

// 在编辑重发的 onSend 函数中，改为：
const onSend = () => {
  const index = messages.findIndex(p => p._id === message._id);
  const newMessages = messages.slice(0, index);
  resetList(newMessages);
  plugin.memory = plugin.memory.slice(0, plugin.memory.findIndex(p => p.key === message._id));
  
  setTimeout(() => {
    sendMsg({ ...message, content });
  }, 300);
  setIsEdit(false);
};

// 额外新增"在树中定位"按钮（user 消息，树模式下显示）
{viewMode === 'tree' && message.role === 'user' && (
  <IconButton
    title="在树形视图中选中此节点"
    onClick={() => switchBranch?.(message._id)}
    className="ml-0 w-auto sm:w-auto px-1 h-6"
    icon={GitFork}
  />
)}
```

---

## 六、完整文件清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| **新建** | `chat-list/types/tree.ts` | 树结构类型定义 |
| **新建** | `chat-list/utils/tree.ts` | 树操作纯函数 |
| **新建** | `chat-list/hook/useChatTree.ts` | 树状态 Hook |
| **新建** | `chat-list/components/view-toggle/index.tsx` | 视图切换按钮 |
| **新建** | `chat-list/components/tree-view/index.tsx` | 树形视图组件 |
| **修改** | `chat-list/types/plugin.tsx` | ChatState 末尾追加 4 个字段 |
| **修改** | `store/chatContext.tsx` | 引入 useChatTree，包装 sendMsg/appendMsg/newChat |
| **修改** | `chat-list/components/app/index.tsx` | 增加 ViewToggle + TreeView 渲染分支 |
| **修改** | `chat-list/components/message/index.tsx` | 增加"在树中选中"按钮 |

---

## 七、改造风险与兼容性保障

### 7.1 关键风险

| 风险点 | 说明 | 缓解措施 |
|--------|------|----------|
| `plugin.memory` 被直接赋值 | `switchBranch` 直接替换 memory 数组，若 plugin 在异步 loop 中正在读 memory 可能产生竞态 | 在 `plugin.stop()` 后再切换；或在 ChatPluginBase 中用 `memoryRef` 替代直接引用 |
| `appendMsg` / `updateMsg` 时序 | 流式更新时 updateMsg 频繁调用，但节点已在首次 appendMsg 时入树，后续 update 只更新 `msgRef.content`，无需重建树 | 在 `onAssistantMsg` 中区分 append（首次）和 update（流式）两种情况 |
| `resetList` 切换分支后滚动位置 | 切换到旧分支时 MessageList 会重新渲染，LocalStore 的滚动位置可能对应旧分支 | 切换分支时清除 LocalStore 的 `scoll-position` |
| 树数据持久化 | 刷新后树丢失 | 第一期可以不做持久化，新增 `serializeTree` / `deserializeTree` 函数后存入 localStorage 即可 |

### 7.2 回退策略

所有树相关逻辑均有 `if (chatTree)` 守卫，`chatTree` 为 `undefined/null` 时完全走原有线性逻辑，可随时通过 feature flag 关闭：

```typescript
const ENABLE_TREE = getLocalStore('feature_tree') === 'true'; // 默认关闭
// chatContext 中：
if (ENABLE_TREE) initTree(conversationId);
```

---

## 八、实施顺序（建议）

```
Week 1 ── 数据层
  ├─ 新建 types/tree.ts
  ├─ 新建 utils/tree.ts
  └─ 新建 hook/useChatTree.ts（单元测试覆盖 rebuildMemoryFromPath）

Week 2 ── 状态层
  ├─ 修改 types/plugin.tsx（追加字段）
  └─ 修改 store/chatContext.tsx（接入 Hook）

Week 3 ── UI 层
  ├─ 新建 view-toggle 组件
  ├─ 新建 tree-view 组件（先用静态布局）
  └─ 修改 App index.tsx

Week 4 ── 打磨
  ├─ Message 组件增加"在树中定位"
  ├─ 树持久化（localStorage）
  └─ Skill 提取完整流程
```

---

## 九、Skill 提取完整流程

```
用户选中任意叶节点
  └─ getPathToRoot(tree, nodeId) → TreePath
       └─ serializePathAsSkill(path) → markdown string
            └─ 可以直接复制 / 保存为 prompt / 传给 LLM 进一步压缩

// 将 Skill 提交给 LLM 压缩为标准 SOP 格式：
const skillSummary = await plugin.chat(
  `请将以下对话路径压缩为一个可复用的 Skill（SOP）：\n\n${skillMarkdown}`,
  'You are a skill extractor. Output a concise, reusable SOP in markdown.'
);
```

这与 `ChatPluginBase.dynamicSkills` 的数据结构直接兼容，提取后可以直接调用 `plugin.dynamicSkills.push({ name, instruction: skillSummary })` 注册为动态 Skill。