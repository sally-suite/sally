import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { IChatTree, TreeNodeKind } from 'chat-list/types/tree';
import { getActivePathIds, getPathToRoot, serializePathAsSkill } from 'chat-list/utils/tree';
import { cn } from 'chat-list/lib/utils';
import useChatState from 'chat-list/hook/useChatState';
import { Bookmark, MessageSquare, Play, GitCommitHorizontal, Pencil, X, Copy } from 'lucide-react';

const COL_W = 180;
const ROW_H = 80;
const COL_GAP = 30;
const PAD = 24;

const KIND_STYLE: Record<TreeNodeKind, { bg: string; activeRing: string }> = {
  root: { bg: 'bg-muted dark:bg-slate-800 border-muted-foreground/20 dark:border-slate-700 text-muted-foreground dark:text-slate-300', activeRing: '' },
  turn: { bg: 'bg-primary/10 dark:bg-primary/30 border-primary/30 dark:border-primary/50 text-primary dark:text-slate-100', activeRing: 'ring-2 ring-primary' },
  placeholder: { bg: 'border-dashed border-muted-foreground/30 dark:border-slate-600 text-muted-foreground dark:text-slate-400 bg-transparent', activeRing: 'ring-2 ring-primary/60' },
};

function KindIcon({ kind }: { kind: TreeNodeKind }) {
  const cls = 'w-3 h-3';
  switch (kind) {
    case 'root': return <Play className={cls} />;
    case 'turn': return <GitCommitHorizontal className={cls} />;
    case 'placeholder': return <Pencil className={cls} />;
  }
}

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
  const { chatTree, switchBranch, status, setViewMode } = useChatState();
  const [showSkill, setShowSkill] = useState(false);
  const [skillText, setSkillText] = useState('');

  // ── 拖拽平移 ──
  const containerRef = useRef<HTMLDivElement>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const panRef = useRef(pan);
  panRef.current = pan;
  const dragging = useRef(false);
  const lastMouse = useRef({ x: 0, y: 0 });

  // ── 缩放 ──
  const [scale, setScale] = useState(1);
  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const zoomIn = useCallback(() => setScale(s => Math.min(s + 0.1, 3)), []);
  const zoomOut = useCallback(() => setScale(s => Math.max(s - 0.1, 0.2)), []);
  const zoomReset = useCallback(() => setScale(1), []);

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

  // ── 键盘缩放 ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        zoomIn();
      } else if (e.key === '-') {
        e.preventDefault();
        zoomOut();
      } else if (e.key === '0') {
        e.preventDefault();
        zoomReset();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [zoomIn, zoomOut, zoomReset]);

  // ── 鼠标滚轮缩放 ──
  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      const delta = -e.deltaY;
      setScale(s => Math.min(3, Math.max(0.2, s + delta * 0.005)));
    },
    []
  );

  const layout = useMemo(
    () => (chatTree ? computeLayout(chatTree) : {}),
    [chatTree]
  );

  const activePathIds = useMemo(
    () => (chatTree ? getActivePathIds(chatTree) : new Set<string>()),
    [chatTree]
  );

  const isGenerating = status !== 'done';
  const generatingNodeId = isGenerating ? chatTree?.currentTurnId : null;

  // ── 自动滚动到活跃节点 ──
  const scrollTarget = chatTree?.currentTurnId || (chatTree ? chatTree.activeNodeId : null);
  const prevScrollTarget = useRef<string | null>(null);
  useEffect(() => {
    const nodeId = scrollTarget;
    if (!nodeId || !containerRef.current) return;
    // 首次进入树视图时也滚动；后续只在节点变化时滚动
    if (prevScrollTarget.current === nodeId) return;
    prevScrollTarget.current = nodeId;

    // 等 layout 更新以及 DOM 就绪
    const tryScroll = () => {
      const p = layout[nodeId];
      if (!p || !containerRef.current) {
        // layout 可能还没算好，再等一帧
        requestAnimationFrame(tryScroll);
        return;
      }

      const curScale = scaleRef.current;
      const curPan = panRef.current;
      const x = PAD + p.col * (COL_W + COL_GAP);
      const y = PAD + p.row * ROW_H;

      // 考虑缩放和平移，计算节点在容器内的实际位置
      const scaledX = x * curScale + curPan.x;
      const scaledY = y * curScale + curPan.y;

      const container = containerRef.current;
      const targetLeft = scaledX - container.clientWidth / 2 + (COL_W * curScale) / 2;
      const targetTop = scaledY - container.clientHeight / 2 + (ROW_H * curScale) / 2;

      container.scrollTo({
        left: Math.max(0, targetLeft),
        top: Math.max(0, targetTop),
        behavior: 'smooth',
      });
    };
    requestAnimationFrame(() => requestAnimationFrame(tryScroll));
  }, [scrollTarget]);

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
    <div className={cn('flex flex-col min-h-0 relative', className)}>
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
        className="flex-1 overflow-auto cursor-grab active:cursor-grabbing select-none relative"
        onMouseDown={handleMouseDown}
        onWheel={handleWheel}
      >
        <div
          className="relative"
          style={{
            width: canvasW,
            height: canvasH,
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
            transformOrigin: '0 0',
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
              ? 'START'
              : node.kind === 'placeholder'
                ? '— INPUT —'
                : (node.summary || '(EMPTY)');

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
                onDoubleClick={() => {
                  if (node.kind !== 'placeholder') setViewMode?.('linear');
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
                  <div className="flex items-center gap-1 mb-1 opacity-60">
                    <KindIcon kind={node.kind} />
                  </div>
                  <div className="truncate leading-snug text-[11px] max-h-10 overflow-hidden">
                    {summary?.substring(0, 60)}
                    {(summary?.length ?? 0) > 60 ? '…' : ''}
                  </div>
                  {node.kind === 'turn' && node.msgRefs.length > 1 && (
                    <div className="flex items-center gap-0.5 text-[10px] text-gray-400 dark:text-slate-500 mt-0.5">
                      <MessageSquare size={10} />
                      <span>{node.msgRefs.length}</span>
                    </div>
                  )}
                  {/* 生成中指示器 */}
                  {node.id === generatingNodeId && (
                    <div className="flex items-center gap-1 mt-1.5 pt-1 border-t border-primary/20 dark:border-primary/30">
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#1D9E75] opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-[#1D9E75]" />
                      </span>
                      <span className="text-[10px] text-[#1D9E75] dark:text-emerald-400 font-medium animate-pulse">
                        生成中…
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

      </div>

      {/* 缩放控件 */}
      <div className="absolute bottom-3 right-3 flex items-center gap-1 z-10 pointer-events-auto">
        <div className="flex items-center rounded-lg border border-gray-200 dark:border-slate-700 bg-white/90 dark:bg-slate-900/90 backdrop-blur shadow-sm">
          <button
            onClick={zoomOut}
            disabled={scale <= 0.2}
            className="w-7 h-7 flex items-center justify-center text-xs text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-l-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            title="缩小 (Cmd+-)"
          >
            −
          </button>
          <button
            onClick={zoomReset}
            className="w-9 h-7 flex items-center justify-center text-[10px] text-gray-500 dark:text-slate-400 hover:bg-gray-100 dark:hover:bg-slate-800 border-l border-r border-gray-200 dark:border-slate-700 transition-colors"
            title="重置缩放 (Cmd+0)"
          >
            {Math.round(scale * 100)}%
          </button>
          <button
            onClick={zoomIn}
            disabled={scale >= 3}
            className="w-7 h-7 flex items-center justify-center text-xs text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-r-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            title="放大 (Cmd++)"
          >
            +
          </button>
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
              <button onClick={() => setShowSkill(false)} className="text-gray-400 hover:text-gray-700 dark:hover:text-slate-300" title="关闭">
                <X size={16} />
              </button>
            </div>
            <pre className="flex-1 overflow-auto text-xs whitespace-pre-wrap text-gray-700 dark:text-slate-300 bg-gray-50 dark:bg-slate-800 rounded-lg p-3 font-mono">
              {skillText}
            </pre>
            <button
              className="mt-3 text-xs border border-gray-200 dark:border-slate-700 rounded-lg py-2 hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors dark:text-slate-200 flex items-center justify-center gap-1"
              onClick={() => navigator.clipboard.writeText(skillText)}
              title="复制到剪贴板"
            >
              <Copy size={12} />
              <span>复制</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}