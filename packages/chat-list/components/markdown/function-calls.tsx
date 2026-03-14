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
        <div key="streaming-loader" className="my-4 flex items-center gap-2 text-slate-400 text-sm p-1 rounded-xl border border-slate-100 bg-slate-50">
            <span className='h-5 w-5 border border-slate-200 rounded-[4px] flex justify-center items-center'>
                <Loader2 height={14} width={14} className='animate-spin text-[#1f2937]' />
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
                        className="border border-gray-200 overflow-hidden rounded bg-[#f6f8fa]"
                    >
                        <div
                            className="flex items-center justify-between p-1 cursor-pointer hover:bg-gray-50 transition-colors duration-200"
                            onClick={() => hasParams && toggleExpand(id)}
                        >
                            <div className="flex items-center min-w-0">
                                {hasParams && (
                                    <span className='h-5 w-5 border border-slate-200 rounded-[4px] flex justify-center items-center'>
                                        <ChevronUp className={cn('text-[#1f2937] transition-transform', isExpanded ? 'rotate-180' : '')} />
                                    </span>
                                )}
                                <span className="text-sm text-slate-800 truncate ml-2">
                                    {snakeToWords(toolName)}
                                </span>
                            </div>
                        </div>

                        {isExpanded && hasParams && (
                            // <div className="px-3 pb-3 border-t border-slate-100 bg-slate-50/60">
                            //     <div className="flex items-center gap-1.5 py-2 text-slate-400">
                            //         <Settings className="w-3 h-3" />
                            //         <span className="text-[10px] font-semibold uppercase tracking-widest">Arguments</span>
                            //     </div> 
                            //     <div className="bg-white border border-slate-200 rounded p-2 overflow-auto max-h-[280px]">
                            //         <pre className="text-xs font-mono text-slate-600 whitespace-pre-wrap break-all leading-relaxed">
                            //             {JSON.stringify(parameters, null, 2)}
                            //         </pre>
                            //     </div>
                            // </div>
                            <div className="bg-[#f6f8fa] p-2 overflow-auto max-h-[280px]">
                                <pre className="text-xs font-mono text-slate-600 whitespace-pre-wrap break-all leading-relaxed">
                                    {JSON.stringify(parameters, null, 2)}
                                </pre>
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
}
