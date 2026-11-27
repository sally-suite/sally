import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, ChevronRight, Loader2 } from 'lucide-react';

interface IThinkingProps {
    status: 'running' | 'success' | 'failed';
    content: string;
    time?: string;
    startTime?: number;
}

export default function Thinking(props: IThinkingProps) {
    const { status, content, time, startTime } = props;
    const [expanded, setExpanded] = useState(false);
    const [elapsed, setElapsed] = useState('');
    const isRunning = status === 'running';
    const intervalRef = React.useRef<any>(null);

    useEffect(() => {
        if (isRunning && startTime) {
            intervalRef.current = setInterval(() => {
                if (!isRunning) {
                    clearInterval(intervalRef.current);
                    intervalRef.current = null;
                    return;
                }
                const duration = ((Date.now() - startTime) / 1000).toFixed(0) + 's';
                setElapsed(duration);
            }, 1000);
        }

        if (!isRunning && startTime) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
            const duration = ((Date.now() - startTime) / 1000).toFixed(0) + 's';
            setElapsed(duration);
        }

        return () => {
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
                intervalRef.current = null;
            }
        };
    }, [isRunning, startTime]);

    return (
        <div className="flex flex-col w-full my-1">
            <div
                className="flex items-center gap-2 cursor-pointer text-gray-500 hover:text-gray-700 dark:text-muted-foreground dark:hover:text-gray-300 transition-colors py-1 select-none"
                onClick={() => setExpanded(!expanded)}
            >
                <div className="flex items-center justify-center w-4 h-4 shrink-0 text-gray-400">
                    {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                    {/* {status === 'running' && (
                        <Loader2 size={14} className="animate-spin text-gray-400" />
                    )} */}
                    <span className={`text-sm font-medium`}>
                        {status === 'running' ? (elapsed ? `Thinking for ${elapsed}...` : 'Thinking...') : (time || elapsed ? `Thought for ${time || elapsed}` : 'Thinking Process')}
                    </span>
                </div>

                {!expanded && (
                    <div className="flex-1 min-w-0 text-xs text-gray-400 truncate opacity-80">
                        {content.replace(/\n/g, ' ')}
                    </div>
                )}
            </div>

            {expanded && (
                <div className="pl-6 pr-2 mb-2" onClick={(e) => {
                    e.stopPropagation();
                    setExpanded(false);
                }}>
                    <div className="text-sm text-gray-500 dark:text-muted-foreground whitespace-pre-wrap leading-6 border-l-2 border-gray-200 dark:border-gray-700 pl-3 py-1">
                        {content}
                        {status === 'running' && (
                            <span className="inline-block w-1.5 h-3 ml-1 bg-gray-400 animate-pulse align-middle" />
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
