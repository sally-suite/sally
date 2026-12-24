import React, { useState, useContext, useMemo } from 'react';
import { ChatContext } from 'chat-list/store/chatContext';
import { CheckCircle2, Circle, Loader2, XCircle, ChevronDown, ChevronUp, ListTodo, Trash2 } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';

export default function TaskProgressBar() {
    const { plugin, tasks, setTasks } = useContext(ChatContext);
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

    return (
        <div className="flex justify-end px-4 mb-2">
            {!isExpanded ? (
                <button
                    onClick={() => setIsExpanded(true)}
                    className="relative w-11 h-11 rounded-full bg-white shadow-[0_4px_12px_rgba(0,0,0,0.08)] border border-slate-100 flex items-center justify-center cursor-pointer hover:scale-105 hover:shadow-[0_6px_16px_rgba(0,0,0,0.12)] active:scale-95 transition-all duration-200 group animate-in fade-in duration-300"
                    title="View task progress"
                >
                    {/* SVG Progress Ring */}
                    <svg className="absolute inset-0 w-11 h-11 transform -rotate-90">
                        <circle
                            className="text-slate-100/80"
                            strokeWidth="3.5"
                            stroke="currentColor"
                            fill="transparent"
                            r="17"
                            cx="22"
                            cy="22"
                        />
                        <circle
                            className="text-primary transition-all duration-500 ease-in-out"
                            strokeWidth="3.5"
                            strokeDasharray={106.8}
                            strokeDashoffset={106.8 - (stats.progress / 100) * 106.8}
                            strokeLinecap="round"
                            stroke="currentColor"
                            fill="transparent"
                            r="17"
                            cx="22"
                            cy="22"
                        />
                    </svg>

                    {/* Stats Text */}
                    <div className="absolute inset-0 flex flex-col items-center justify-center leading-none select-none">
                        <span className="text-[10px] font-bold text-slate-700 tracking-tighter">
                            {stats.completed}/{stats.total}
                        </span>
                    </div>

                    {/* Active Status Pulse Badge */}
                    {stats.running > 0 && (
                        <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary"></span>
                        </span>
                    )}

                    {/* Tooltip on Hover */}
                    <div className="absolute right-full mr-2 px-2 py-1 rounded bg-slate-800 text-white text-[10px] font-medium opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-200 whitespace-nowrap shadow-sm">
                        {stats.running > 0 ? 'Executing tasks...' : 'All tasks completed'}
                    </div>
                </button>
            ) : (
                <div className="w-72 bg-white/95 backdrop-blur-md border border-slate-200 rounded-xl shadow-xl p-3 flex flex-col animate-in fade-in zoom-in-95 duration-200">
                    {/* Header */}
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100 mb-2">
                        <div className="flex items-center gap-2">
                            <ListTodo size={14} className="text-primary" />
                            <span className="text-xs font-bold text-slate-800">
                                {stats.running > 0 ? 'Executing Tasks...' : 'Tasks Progress'}
                            </span>
                        </div>
                        <button
                            onClick={() => setIsExpanded(false)}
                            className="text-slate-400 hover:text-slate-600 p-0.5 hover:bg-slate-100 rounded-md transition-colors"
                            title="Collapse panel"
                        >
                            <ChevronDown size={14} />
                        </button>
                    </div>

                    {/* Task Details List */}
                    <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                        {filteredTasks.map((task) => (
                            <div
                                key={task.id}
                                className="flex items-center gap-2.5 p-1 rounded-lg hover:bg-slate-50/50 transition-colors group/item"
                            >
                                <div className="mt-0.5 shrink-0">
                                    {task.status === 'completed' && <CheckCircle2 size={14} className="text-green-500" />}
                                    {task.status === 'running' && <Loader2 size={14} className="text-primary animate-spin" />}
                                    {task.status === 'failed' && <XCircle size={14} className="text-red-500" />}
                                    {task.status === 'pending' && <Circle size={14} className="text-slate-300" />}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className={cn(
                                        "text-[11px] font-medium transition-colors leading-tight truncate",
                                        task.status === 'completed' ? "text-slate-400 line-through" : "text-slate-700"
                                    )}>
                                        {task.description}
                                    </div>
                                </div>
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        handleDelete(task.id);
                                    }}
                                    className="opacity-0 group-hover/item:opacity-100 p-1 hover:bg-red-50 hover:text-red-500 text-slate-400 rounded transition-all"
                                >
                                    <Trash2 size={12} />
                                </button>
                            </div>
                        ))}
                    </div>

                    {/* Progress Stats Footer */}
                    <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between">
                        <div className="text-[10px] text-slate-500 flex items-center gap-2">
                            <span>{stats.completed}/{stats.total} done</span>
                            {stats.running > 0 && (
                                <span className="flex items-center gap-1 text-primary font-medium">
                                    <Loader2 size={9} className="animate-spin" />
                                    {stats.running} run
                                </span>
                            )}
                            {stats.failed > 0 && (
                                <span className="text-red-500 font-medium">{stats.failed} fail</span>
                            )}
                        </div>
                        {/* Linear Progress Bar */}
                        <div className="w-24 h-1.5 bg-slate-100 rounded-full overflow-hidden relative">
                            <div
                                className="h-full bg-primary shadow-[0_0_8px_hsl(var(--primary)/0.5)] transition-all duration-500"
                                style={{ width: `${stats.progress}%` }}
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
