import React, { useState, useMemo } from 'react';
import { XCircle, Trash2, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';

export default function TaskProgressBar() {
    const plugin = useAgentStore((s) => s.plugin);
    const tasks = useProjectStore((s) => s.tasks);
    const setTasks = useProjectStore((s) => s.setTasks);
    const [isExpanded, setIsExpanded] = useState(false);
    const conversationId = plugin?.conversationId;

    const filteredTasks = useMemo(() => {
        return (tasks || []).filter(t => t.conversationId === conversationId);
    }, [tasks, conversationId]);

    const stats = useMemo(() => {
        const total = filteredTasks.length;
        const completed = filteredTasks.filter(t => t.status === 'completed').length;
        const running = filteredTasks.filter(t => t.status === 'running').length;
        const failed = filteredTasks.filter(t => t.status === 'failed').length;
        const progress = total > 0 ? (completed / total) * 100 : 0;
        return { total, completed, running, failed, progress };
    }, [filteredTasks]);

    const handleDelete = (id: string) => {
        setTasks(prev => prev.filter(t => t.id !== id));
    };

    if (filteredTasks.length === 0) return null;

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'completed': return 'bg-green-500';
            case 'running': return 'bg-primary';
            case 'failed': return 'bg-red-500';
            default: return 'bg-slate-200';
        }
    };

    return (
        <div className="mx-1">
            {/* Expanded detail panel — slides down above the bar */}
            {isExpanded && (
                <div className="border border-slate-200 dark:border-border border-b-0 rounded-t-xl bg-white/95 dark:bg-card/95 backdrop-blur-md max-h-44 overflow-y-auto">
                    <div className="p-1.5 space-y-0.5">
                        {filteredTasks.map((task) => (
                            <div
                                key={task.id}
                                className="flex items-center gap-2 px-1.5 py-1 rounded-lg hover:bg-slate-50 dark:hover:bg-accent transition-colors group/item"
                            >
                                {/* Status dot */}
                                <div className={cn('w-1.5 h-1.5 rounded-full flex-shrink-0 mt-px', getStatusColor(task.status))} />

                                {/* Description */}
                                <span className={cn(
                                    'flex-1 min-w-0 text-[11px] leading-tight truncate',
                                    task.status === 'completed'
                                        ? 'text-slate-400 dark:text-muted-foreground line-through'
                                        : task.status === 'failed'
                                            ? 'text-red-500 dark:text-red-400'
                                            : 'text-slate-600 dark:text-foreground'
                                )}>
                                    {task.description}
                                </span>

                                {/* Running indicator */}
                                {task.status === 'running' && (
                                    <span className="w-1.5 h-1.5 rounded-full bg-primary animate-ping flex-shrink-0" />
                                )}
                                {task.status === 'failed' && (
                                    <XCircle size={10} className="text-red-400 flex-shrink-0" />
                                )}

                                {/* Delete */}
                                <button
                                    onClick={(e) => { e.stopPropagation(); handleDelete(task.id); }}
                                    className="opacity-0 group-hover/item:opacity-100 p-0.5 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-500 dark:hover:text-red-400 text-slate-300 dark:text-muted-foreground rounded transition-all"
                                >
                                    <Trash2 size={11} />
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* ── Compact status bar ── */}
            <div
                className={cn(
                    'border border-slate-200 dark:border-border bg-white/95 dark:bg-card/95 backdrop-blur-md px-2.5 py-1.5 cursor-pointer',
                    'hover:bg-slate-50/80 dark:hover:bg-accent/80 transition-colors',
                    isExpanded ? 'rounded-b-xl' : 'rounded-xl'
                )}
                onClick={() => setIsExpanded(v => !v)}
            >
                <div className="flex items-center gap-2">
                    {/* Task dot indicators */}
                    <div className="flex items-center gap-1 flex-shrink-0">
                        {filteredTasks.map((task) => (
                            <div key={task.id} className="relative w-2 h-2 flex-shrink-0" title={task.description}>
                                {task.status === 'running' && (
                                    <span className="absolute inset-0 rounded-full bg-primary animate-ping opacity-60" />
                                )}
                                <span className={cn('absolute inset-0 rounded-full', getStatusColor(task.status))} />
                            </div>
                        ))}
                    </div>

                    {/* Progress bar — running state shown as animated trailing dot, not extra text */}
                    <div className="flex-1 min-w-0 h-1 bg-slate-100 dark:bg-secondary rounded-full overflow-hidden relative">
                        <div
                            className="h-full bg-primary rounded-full transition-all duration-500"
                            style={{ width: `${stats.progress}%` }}
                        />
                    </div>

                    {/* Stats text — fixed layout, never changes element count */}
                    <div className="flex items-center gap-1.5 flex-shrink-0 text-[11px] w-[20px] justify-end">
                        <span className={cn(
                            'tabular-nums',
                            stats.failed > 0 ? 'text-red-500 dark:text-red-400' : 'text-slate-400 dark:text-muted-foreground'
                        )}>
                            {stats.failed > 0
                                ? `${stats.failed}`
                                : `${stats.completed}/${stats.total}`
                            }
                        </span>
                    </div>

                    {/* Expand toggle */}
                    <button
                        onClick={(e) => { e.stopPropagation(); setIsExpanded(v => !v); }}
                        className="text-slate-300 dark:text-muted-foreground hover:text-slate-500 dark:hover:text-foreground transition-colors flex-shrink-0 -mr-0.5"
                        aria-label={isExpanded ? 'Close' : 'Open'}
                    >
                        {isExpanded
                            ? <ChevronDown size={13} />
                            : <ChevronUp size={13} />
                        }
                    </button>
                </div>
            </div>
        </div>
    );
}