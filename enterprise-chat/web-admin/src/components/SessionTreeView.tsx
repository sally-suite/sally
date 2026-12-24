import React, { useMemo } from 'react';
import { GitCommitHorizontal, Play, Pencil, MessageSquare } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Read-only renderer for the IChatTree conversation-branch snapshot stored in
 * the `session_trees` table. Adapted from packages/chat-list/components/tree-view.
 *
 * Tree shape: { rootId, activeNodeId, currentTurnId, conversationId,
 *               nodes: Record<id, { id, kind, parentId, children, summary,
 *                                  msgRefs, memoryRefs, createdAt }> }
 */

const COL_W = 190;
const ROW_H = 64;
const COL_GAP = 28;
const PAD = 18;

type TreeNodeKind = 'root' | 'turn' | 'placeholder';

interface TreeNode {
  id: string;
  kind: TreeNodeKind;
  parentId: string | null;
  children: string[];
  summary?: string;
  msgRefs?: any[];
  memoryRefs?: any[];
}

interface TreeShape {
  rootId: string;
  activeNodeId: string;
  currentTurnId?: string | null;
  nodes: Record<string, TreeNode>;
}

const KIND_STYLE: Record<TreeNodeKind, { bg: string; activeRing: string }> = {
  root: { bg: 'bg-muted border-muted-foreground/30 text-muted-foreground', activeRing: '' },
  turn: { bg: 'bg-primary/10 border-primary/30 text-primary', activeRing: 'ring-2 ring-primary' },
  placeholder: { bg: 'border-dashed border-muted-foreground/40 bg-transparent text-muted-foreground', activeRing: 'ring-2 ring-primary/50' },
};

function KindIcon({ kind }: { kind: TreeNodeKind }) {
  const cls = 'h-3 w-3';
  switch (kind) {
    case 'root': return <Play className={cls} />;
    case 'turn': return <GitCommitHorizontal className={cls} />;
    case 'placeholder': return <Pencil className={cls} />;
  }
}

interface LayoutPos { col: number; row: number }

function computeLayout(tree: TreeShape): Record<string, LayoutPos> {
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
      const rows = node.children.map((c) => pos[c]?.row ?? startRow);
      pos[id].row = (Math.min(...rows) + Math.max(...rows)) / 2;
    }
    return nextRow;
  }
  traverse(tree.rootId, 0);
  return pos;
}

function getActivePathIds(tree: TreeShape): Set<string> {
  const ids = new Set<string>();
  let id: string | null | undefined = tree.activeNodeId;
  let guard = 0;
  while (id && tree.nodes[id] && guard++ < 10000) {
    ids.add(id);
    id = tree.nodes[id].parentId;
  }
  return ids;
}

export default function SessionTreeView({ tree }: { tree: TreeShape | null }) {
  const layout = useMemo(() => (tree ? computeLayout(tree) : {}), [tree]);
  const activePath = useMemo(() => (tree ? getActivePathIds(tree) : new Set<string>()), [tree]);

  if (!tree || !tree.nodes) {
    return <p className="text-sm text-muted-foreground">暂无会话分支数据</p>;
  }

  const nodeList = Object.values(tree.nodes);
  if (nodeList.length === 0) {
    return <p className="text-sm text-muted-foreground">暂无会话分支数据</p>;
  }

  // Bounding box of the tree in layout space.
  let maxCol = 0;
  let maxRow = 0;
  for (const p of Object.values(layout)) {
    if (p.col > maxCol) maxCol = p.col;
    if (p.row > maxRow) maxRow = p.row;
  }
  const width = PAD * 2 + maxCol * (COL_W + COL_GAP) + COL_W;
  const height = PAD * 2 + (maxRow + 1) * ROW_H;

  return (
    <div className="overflow-auto rounded-md border bg-muted/20">
      <div className="relative" style={{ width, height, minWidth: '100%' }}>
        <svg
          className="absolute inset-0"
          width={width}
          height={height}
          style={{ overflow: 'visible' }}
        >
          {nodeList.map((node) =>
            node.children.map((childId) => {
              const p = layout[node.id];
              const c = layout[childId];
              if (!p || !c) return null;
              const x1 = PAD + p.col * (COL_W + COL_GAP) + COL_W;
              const y1 = PAD + p.row * ROW_H + ROW_H / 2;
              const x2 = PAD + c.col * (COL_W + COL_GAP);
              const y2 = PAD + c.row * ROW_H + ROW_H / 2;
              const mx = (x1 + x2) / 2;
              const isActive = activePath.has(node.id) && activePath.has(childId);
              const isPlaceholder = tree.nodes[childId]?.kind === 'placeholder';
              return (
                <path
                  key={`${node.id}-${childId}`}
                  d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`}
                  fill="none"
                  className={isActive ? 'stroke-[#1D9E75]' : 'stroke-muted-foreground/40'}
                  strokeWidth={isActive ? 1.5 : 0.8}
                  strokeDasharray={isPlaceholder ? '4 3' : undefined}
                  strokeLinecap="round"
                />
              );
            })
          )}
        </svg>

        {nodeList.map((node) => {
          const p = layout[node.id];
          if (!p) return null;
          const x = PAD + p.col * (COL_W + COL_GAP);
          const y = PAD + p.row * ROW_H;
          const isActive = node.id === tree.activeNodeId;
          const isOnPath = activePath.has(node.id);
          const style = KIND_STYLE[node.kind];
          const summary =
            node.kind === 'root'
              ? 'START'
              : node.kind === 'placeholder'
                ? '— INPUT —'
                : node.summary || '(EMPTY)';

          return (
            <div
              key={node.id}
              className={cn(
                'absolute select-none rounded-lg border px-2.5 py-2 text-xs transition-colors',
                style.bg,
                isActive && style.activeRing,
                !isOnPath && !isActive && 'opacity-60'
              )}
              style={{ left: x, top: y, width: COL_W }}
              title={summary}
            >
              <div className="mb-1 flex items-center gap-1 opacity-60">
                <KindIcon kind={node.kind} />
              </div>
              <div className="max-h-10 truncate text-[11px] leading-snug">
                {summary}
              </div>
              {node.kind === 'turn' && node.msgRefs && node.msgRefs.length > 0 && (
                <div className="mt-1 flex items-center gap-0.5 text-[10px] opacity-60">
                  <MessageSquare className="h-2.5 w-2.5" />
                  <span>{node.msgRefs.length}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

