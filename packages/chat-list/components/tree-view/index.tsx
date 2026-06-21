import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { IChatTree, TreeNodeKind } from 'chat-list/types/tree';
import { getActivePathIds, getPathToRoot, serializePathAsSkill } from 'chat-list/utils/tree';
import { cn } from 'chat-list/lib/utils';
import useChatState from 'chat-list/hook/useChatState';
import { Bookmark } from 'lucide-react';

const COL_W = 180;
const ROW_H = 80;
const COL_GAP = 30;
const PAD = 24;

const KIND_STYLE: Record<TreeNodeKind, { label: string; bg: string; activeRing: string }> = {
  root: { label: 'START', bg: 'bg-muted dark:bg-slate-800 border-muted-foreground/20 dark:border-slate-700 text-muted-foreground dark:text-slate-300', activeRing: '' },
  turn: { label: 'TURN', bg: 'bg-primary/10 dark:bg-primary/30 border-primary/30 dark:border-primary/50 text-primary dark:text-slate-100', activeRing: 'ring-2 ring-primary' },
  placeholder: { label: 'INPUT', bg: 'border-dashed border-muted-foreground/30 dark:border-slate-600 text-muted-foreground dark:text-slate-400 bg-transparent', activeRing: 'ring-2 ring-primary/60' },
};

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

interface TreeViewProps {
  className?: string;
}

export default function TreeView({ className }: TreeViewProps) {
  const { chatTree, switchBranch } = useChatState();
  const [showSkill, setShowSkill] = useState(false);
  const [skillText, setSkillText] = useState('');

  // ── 拖拽平移 ──
  const containerRef = useRef<HTMLDivElement>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragging = useRef(false);
  const lastMouse = useRef({ x: 0, y: 0 });

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    // 只在画布背景上拖拽，不拦截节点点击
    if ((e.target as HTMLElement).closest('[data-node]')) return;
    dragging.current = true;
    lastMouse.current = { x: e.clientX, y: e.clientY };
    e.preventDefault();
  }, []);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!dragging.current) return;
      const dx = e.clientX - lastMouse.current.x;
      const dy = e.clientY - lastMouse.current.y;
      lastMouse.current = { x: e.clientX, y: e.clientY };
      setPan(prev => ({ x: prev.x + dx, y: prev.y + dy }));
    };
    const handleMouseUp = () => {
      dragging.current = false;
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  const layout = useMemo(
    () => (chatTree ? computeLayout(chatTree) : {}),
    [chatTree]
  );

  const activePathIds = useMemo(
    () => (chatTree ? getActivePathIds(chatTree) : new Set<string>()),
    [chatTree]
  );

  const handleNodeClick = useCallback(
    (nodeId: string) => {
      const node = chatTree?.nodes[nodeId];
      if (!node || node.kind === 'placeholder') return;
      switchBranch?.(nodeId);
    },
    [chatTree, switchBranch]
  );

  const handleExtractSkill = () => {
    if (!chatTree) return;
    const path = getPathToRoot(chatTree, chatTree.activeNodeId);
    setSkillText(serializePathAsSkill(path));
    setShowSkill(true);
  };

  if (!chatTree) {
    return (
      <div className="flex items-center justify-center h-full text-gray-400 dark:text-slate-500 text-sm">
        开始对话后，树形结构将在此显示
      </div>
    );
  }

  const maxCol = Math.max(...Object.values(layout).map(p => p.col), 0);
  const maxRow = Math.max(...Object.values(layout).map(p => p.row), 0);
  const canvasW = Math.max((maxCol + 1) * (COL_W + COL_GAP) + PAD * 2, 600);
  const canvasH = Math.max((maxRow + 1) * ROW_H + PAD * 2, 400);

  return (
    <div className={cn('flex flex-col min-h-0', className)}>
      {/* 工具栏 */}
      {/* <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100 dark:border-slate-800 shrink-0">
        <span className="text-xs text-gray-400 dark:text-slate-500">
          {Object.keys(chatTree.nodes).length} 个节点 · 拖拽空白区域平移画布
        </span>
        <button
          onClick={handleExtractSkill}
          className="flex items-center gap-1 text-xs text-gray-500 dark:text-slate-400 hover:text-gray-800 dark:hover:text-slate-200 transition-colors"
        >
          <Bookmark size={12} />
          提取 Skill
        </button>
      </div> */}

      {/* 画布容器：overflow-auto 内部滚动 */}
      <div
        ref={containerRef}
        className="flex-1 overflow-auto cursor-grab active:cursor-grabbing select-none"
        onMouseDown={handleMouseDown}
      >
        <div
          className="relative"
          style={{
            width: canvasW,
            height: canvasH,
            transform: `translate(${pan.x}px, ${pan.y}px)`,
          }}
        >
          {/* SVG 连线 */}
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
                const x1 = PAD + p.col * (COL_W + COL_GAP) + COL_W;
                const y1 = PAD + p.row * ROW_H + ROW_H / 2;
                const x2 = PAD + c.col * (COL_W + COL_GAP);
                const y2 = PAD + c.row * ROW_H + ROW_H / 2;
                const mx = (x1 + x2) / 2;
                const isActive = activePathIds.has(node.id) && activePathIds.has(childId);
                const isPlaceholder = chatTree.nodes[childId]?.kind === 'placeholder';
                return (
                  <path
                    key={`${node.id}-${childId}`}
                    d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`}
                    fill="none"
                    className={
                      isActive
                        ? 'stroke-[#1D9E75]'
                        : 'stroke-gray-300 dark:stroke-slate-700'
                    }
                    strokeWidth={isActive ? 1.5 : 0.8}
                    strokeDasharray={isPlaceholder ? '4 3' : undefined}
                    strokeLinecap="round"
                  />
                );
              })
            )}
          </svg>

          {/* 节点 */}
          {Object.values(chatTree.nodes).map(node => {
            const p = layout[node.id];
            if (!p) return null;
            const x = PAD + p.col * (COL_W + COL_GAP);
            const y = PAD + p.row * ROW_H;
            const isActive = node.id === chatTree.activeNodeId;
            const isOnPath = activePathIds.has(node.id);
            const style = KIND_STYLE[node.kind];
            const summary = node.kind === 'root'
              ? '会话开始'
              : node.kind === 'placeholder'
                ? '— 点击此处，输入追问 —'
                : (node.summary || '（空回合）');

            return (
              <div
                key={node.id}
                data-node={node.id}
                className={cn(
                  'absolute select-none transition-all duration-150 hover:-translate-y-0.5',
                  node.kind !== 'placeholder' ? 'cursor-pointer' : 'cursor-default'
                )}
                style={{ left: x, top: y, width: COL_W }}
                onClick={() => {
                  if (node.kind !== 'placeholder') handleNodeClick(node.id);
                }}
              >
                <div
                  className={cn(
                    'rounded-lg border px-2.5 py-2 text-xs',
                    style.bg,
                    isActive && style.activeRing,
                    !isOnPath && !isActive && 'opacity-60'
                  )}
                >
                  <div className="font-semibold text-[10px] tracking-wide mb-1 opacity-60">
                    {style.label}
                  </div>
                  <div className="truncate leading-snug text-[11px] max-h-10 overflow-hidden">
                    {summary?.substring(0, 60)}
                    {(summary?.length ?? 0) > 60 ? '…' : ''}
                  </div>
                  {node.kind === 'turn' && node.msgRefs.length > 1 && (
                    <div className="text-[10px] text-gray-400 dark:text-slate-500 mt-0.5">
                      {node.msgRefs.length} 条消息
                    </div>
                  )}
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
              <h3 className="text-sm font-medium dark:text-slate-100">Skill 路径</h3>
              <button onClick={() => setShowSkill(false)} className="text-gray-400 hover:text-gray-700 dark:hover:text-slate-300 text-xs">
                关闭
              </button>
            </div>
            <pre className="flex-1 overflow-auto text-xs whitespace-pre-wrap text-gray-700 dark:text-slate-300 bg-gray-50 dark:bg-slate-800 rounded-lg p-3 font-mono">
              {skillText}
            </pre>
            <button
              className="mt-3 text-xs border border-gray-200 dark:border-slate-700 rounded-lg py-2 hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors dark:text-slate-200"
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