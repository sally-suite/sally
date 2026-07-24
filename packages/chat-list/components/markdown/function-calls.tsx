import React, { useState } from 'react';
import { snakeToWords } from 'chat-list/utils';
import { ChevronDown, ChevronRight, Play, Settings, Loader2, Wrench, ChevronUp } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';

interface IFunctionCall {
    id?: string;
    type?: string;
    function: {
        name: string;
        parameters?: any;
    };
}

interface IFunctionCallsProps {
    children: string;
}

function tryParseJson(text: string): IFunctionCall[] | null {
    try {
        const clean = text.trim();
        const parsed = JSON.parse(clean);
        return Array.isArray(parsed) ? parsed : [parsed];
    } catch {
        // Try partial parse: find last complete object in the array
        try {
            // Attempt to close open JSON for streaming
            const bracketed = text.trim().startsWith('[') ? text : `[${text}`;
            // Find last complete object by trimming incomplete tail
            const lastClose = bracketed.lastIndexOf('}');
            if (lastClose === -1) return null;
            const tryStr = bracketed.slice(0, lastClose + 1) + ']';
            const parsed = JSON.parse(tryStr);
            return Array.isArray(parsed) ? parsed : [parsed];
        } catch {
            return null;
        }
    }
}

function LoadingState() {
    return (
        <div key="streaming-loader" className="my-4 flex items-center gap-2 text-slate-400 text-sm p-1 rounded-xl border border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
            <span className='h-5 w-5 border border-slate-200 dark:border-slate-600 rounded-[4px] flex justify-center items-center'>
                <Loader2 height={14} width={14} className='animate-spin text-[#1f2937] dark:text-slate-300' />
            </span>
            <span>Preparing tools...</span>
        </div>
    );
}

export default function FunctionCalls({ children }: IFunctionCallsProps) {
    const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

    const rawText = typeof children === 'string' ? children : '';
    const calls = tryParseJson(rawText);
    const isStreaming = calls === null;

    const toggleExpand = (id: string) => {
        setExpandedIds(prev => ({
            ...prev,
            [id]: !prev[id]
        }));
    };

    if (isStreaming) {
        return (
            <LoadingState key="streaming-loader" />
        );
    }

    return (
        <div className="my-4 space-y-2">
            {calls.map((call, index) => {
                const id = call.id || `call-${index}`;
                const isExpanded = expandedIds[id];
                const toolName = call.function?.name || 'unknown_tool';
                const parameters = call.function?.parameters ?? {};
                const hasParams = Object.keys(parameters).length > 0;

                return (
                    <div
                        key={id}
                        className="border border-gray-200 dark:border-slate-700 overflow-hidden rounded bg-[#f6f8fa] dark:bg-slate-950"
                    >
                        <div
                            className="flex items-center justify-between p-1 cursor-pointer hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors duration-200"
                            onClick={() => hasParams && toggleExpand(id)}
                        >
                            <div className="flex items-center min-w-0">
                                {hasParams && (
                                    <span className='h-5 w-5 border border-slate-200 dark:border-slate-600 rounded-[4px] flex justify-center items-center'>
                                        <ChevronUp className={cn('text-[#1f2937] dark:text-slate-300 transition-transform', isExpanded ? 'rotate-180' : '')} />
                                    </span>
                                )}
                                <span className="text-sm text-slate-800 dark:text-slate-300 truncate ml-2">
                                    {snakeToWords(toolName)}
                                </span>
                            </div>
                        </div>

                        {isExpanded && hasParams && (
                            <div className="bg-[#f6f8fa] dark:bg-slate-900 p-0 overflow-auto max-h-[280px]">
                                <pre className="text-xs font-mono text-slate-600 dark:text-slate-400 whitespace-pre-wrap break-all leading-relaxed">
                                    <code>
                                        {JSON.stringify(parameters, null, 2)}
                                    </code>
                                </pre>
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
}
