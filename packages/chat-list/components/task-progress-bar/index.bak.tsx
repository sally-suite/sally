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
        <div className="mx-1 mb-1 group">
            {/* Expanded List (Above Main Bar for Upward Expansion) */}
            {isExpanded && (
                <div className="bg-white/90 backdrop-blur-md border border-slate-200 border-b-0 rounded-t-xl shadow-lg max-h-48 overflow-y-auto animate-in slide-in-from-bottom-2 duration-300">
                    <div className="p-1.5 space-y-0.5">
                        {filteredTasks.map((task) => (
                            <div
                                key={task.id}
                                className="flex items-center gap-2.5 p-1 rounded-lg hover:bg-slate-50/50 transition-colors group/item"
                            >
                                <div className="mt-0.5">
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
                </div>
            )}

            {/* Main Bar */}
            <div
                className={cn(
                    "relative overflow-hidden transition-all duration-300 ease-in-out",
                    "bg-white/90 backdrop-blur-md border border-slate-200 shadow-sm",
                    isExpanded ? "rounded-b-xl" : "rounded-xl"
                )}
            >
                {/* Progress Background */}
                <div
                    className="absolute bottom-0 left-0 h-0.5 bg-primary/10 transition-all duration-500"
                    style={{ width: '100%' }}
                />
                <div
                    className="absolute bottom-0 left-0 h-0.5 bg-primary shadow-[0_0_8px_hsl(var(--primary)/0.5)] transition-all duration-500"
                    style={{ width: `${stats.progress}%` }}
                />

                <div className="flex items-center justify-between px-2 py-1 cursor-pointer" onClick={() => setIsExpanded(!isExpanded)}>
                    <div className="flex items-center gap-2.5">
                        <div className="flex items-center justify-center w-6 h-6 rounded-lg bg-primary/10 text-primary">
                            <ListTodo size={14} />
                        </div>
                        <div>
                            <div className="text-[12px] font-semibold text-slate-800 leading-none">
                                {stats.running > 0 ? 'Executing Tasks...' : 'Tasks Progress'}
                            </div>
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
                        </div>
                    </div>

                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            setIsExpanded(!isExpanded)
                        }}
                        className="p-1 hover:bg-slate-100 rounded-md text-slate-400 transition-colors"
                    >
                        {isExpanded ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                    </button>
                </div>
            </div>
        </div>
    );
}
