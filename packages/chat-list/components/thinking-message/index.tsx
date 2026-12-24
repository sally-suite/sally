import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface IThinkingProps {
    status: 'running' | 'success' | 'failed';
    content: string;
    time?: string;
    startTime?: number;
}

export default function Thinking(props: IThinkingProps) {
    const { status, content, time, startTime } = props;
    const { t, i18n } = useTranslation('base');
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

    const title = useMemo(() => {
        const elapsedLabel = elapsed || time || '';
        if (status === 'running') {
            return elapsedLabel
                ? t('chat.thinking.runningElapsed', { elapsed: elapsedLabel })
                : t('chat.thinking.running');
        }
        return elapsedLabel
            ? t('chat.thinking.doneElapsed', { elapsed: elapsedLabel })
            : t('chat.thinking.done');
    }, [status, elapsed, time, t, i18n.language]);

    return (
        <div className="flex flex-col w-full my-1">
            <div
                className="flex items-start gap-2 cursor-pointer text-gray-500 hover:text-gray-700 dark:text-muted-foreground dark:hover:text-gray-300 transition-colors py-1 select-none"
                onClick={() => setExpanded(!expanded)}
            >
                <div className="flex items-center justify-center w-4 h-4 shrink-0 text-gray-400 mt-0.5">
                    {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                </div>

                <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                    <span className="text-sm font-medium text-gray-600 dark:text-foreground">{title}</span>
                    {!expanded && content.trim() ? (
                        <span className="text-xs text-gray-400 dark:text-muted-foreground line-clamp-2 leading-relaxed">
                            {content.replace(/\n/g, ' ')}
                        </span>
                    ) : null}
                </div>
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
