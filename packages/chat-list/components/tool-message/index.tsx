import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, ChevronRight, Loader2, Minus, Wrench, X } from 'lucide-react';
import ReactMarkdown from 'chat-list/components/markdown';
import type { ToolMessageMeta } from 'chat-list/types/message';
import { toolResultToString } from 'chat-list/utils/tool-result';
import { openSubSession } from 'chat-list/service/open-sub-session';

interface IToolMessageProps {
    tool: ToolMessageMeta;
}

const RESULT_MAX_CHARS = 20000;

/** One clickable child-session row on the delegate tool card. */
interface ForkSubSessionRef {
    childSessionId: string;
    agent: string;
    task: string;
    status: string;
}

/**
 * Sub-agent delegation (design §6.6): recover the child-session list from the card's
 * own persisted data — `args.tasks` carries the agent/task text, the delegate
 * tool's result JSON carries childSessionId/status per child. No server-side
 * event changes, and the same parse works for the live stream and the
 * session-restored card (session-persist stores both fields verbatim).
 */
function parseForkSubSessions(tool: ToolMessageMeta): ForkSubSessionRef[] | undefined {
    if (tool.name !== 'delegate' || tool.status === 'running') return undefined;
    let tasks: any[] = [];
    try {
        const parsed = JSON.parse(tool.args ?? '');
        if (Array.isArray(parsed?.tasks)) tasks = parsed.tasks;
    } catch { /* args not JSON — task text falls back to result */ }
    let results: any[] = [];
    try {
        const parsed = JSON.parse(toolResultToString(tool.result));
        if (Array.isArray(parsed?.results)) results = parsed.results;
    } catch { /* not settled yet, or an error string result */ }
    const refs = results.map((r, i) => ({
        childSessionId: String(r?.childSessionId ?? ''),
        agent: String(r?.agent ?? tasks[i]?.agent ?? 'sub'),
        task: String(r?.task ?? tasks[i]?.task ?? ''),
        status: String(r?.status ?? ''),
    })).filter((r) => r.childSessionId);
    return refs.length ? refs : undefined;
}

function ForkSubSessionIcon({ status }: { status: string }) {
    if (status === 'completed') return <CheckCircle2 size={12} className="text-emerald-500 flex-shrink-0" />;
    if (status === 'error') return <X size={12} className="text-red-500 flex-shrink-0" />;
    if (status === 'partial') return <AlertCircle size={12} className="text-amber-500 flex-shrink-0" />;
    return <Minus size={12} className="text-gray-400 flex-shrink-0" />;
}

function ForkSubSessionList({ subs }: { subs: ForkSubSessionRef[] }) {
    return (
        <div className='mt-1.5'>
            <div className='text-[10px] uppercase tracking-wide text-gray-400 dark:text-muted-foreground mb-0.5'>sub-agent sessions</div>
            <div className='flex flex-col gap-0.5'>
                {subs.map((sub) => (
                    <button
                        key={sub.childSessionId}
                        type='button'
                        onClick={(e) => {
                            e.stopPropagation();
                            void openSubSession(sub.childSessionId);
                        }}
                        title={sub.task}
                        className='flex flex-row items-center gap-1.5 px-1.5 py-1 rounded text-left text-xs cursor-pointer transition-colors text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground'
                    >
                        <ForkSubSessionIcon status={sub.status} />
                        <span className='truncate flex-1 leading-tight'>{sub.task || sub.agent}</span>
                        <span className='flex-shrink-0 px-1 py-px rounded bg-gray-100 text-[9px] uppercase tracking-wide text-gray-500 dark:bg-accent dark:text-muted-foreground'>
                            {sub.agent}
                        </span>
                    </button>
                ))}
            </div>
        </div>
    );
}

function Section({ label, isError, children }: { label: string; isError?: boolean; children: React.ReactNode }) {
    return (
        <div className='mt-1.5'>
            <div className='text-[10px] uppercase tracking-wide text-gray-400 dark:text-muted-foreground mb-0.5'>{label}</div>
            <pre className={`
                text-xs whitespace-pre-wrap break-all rounded p-1.5 overflow-auto max-h-56
                ${isError
                    ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/30 dark:text-rose-300'
                    : 'bg-gray-50 text-gray-700 dark:bg-secondary dark:text-foreground'}
            `}>
                {children}
            </pre>
        </div>
    );
}

function prettyJson(raw: string): string {
    try {
        return JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
        return raw;
    }
}

export default function ToolMessage(props: IToolMessageProps) {
    const { tool } = props;
    const { status, name, title, summary, args, result, durationMs, text } = tool;
    const [open, setOpen] = useState(false);
    const subSessions = parseForkSubSessions(tool);

    const running = status === 'running';
    const failed = status === 'failed';

    const resultText = toolResultToString(result);

    // Collapsed summary: on failure show the error's first line (red).
    const errorFirstLine = failed && resultText ? resultText.split('\n')[0].slice(0, 120) : '';
    const lineSummary = failed && errorFirstLine ? errorFirstLine : (summary || text?.split('\n')[0] || '');

    const renderResult = () => {
        const clipped = resultText.slice(0, RESULT_MAX_CHARS);
        return clipped + (resultText.length > RESULT_MAX_CHARS ? '\n…(truncated)' : '');
    };

    return (
        <div className='w-full'>
            {/* collapsed row: the whole row is the toggle */}
            <button
                className='flex flex-row items-center w-full py-1 text-left group'
                onClick={() => setOpen(!open)}
            >
                <span className='w-5 h-5 shrink-0 flex items-center justify-center'>
                    {running && <Loader2 height={16} width={16} className='animate-spin text-gray-400' />}
                    {!running && !failed && <CheckCircle2 height={16} width={16} className='text-emerald-500' />}
                    {failed && <AlertCircle height={16} width={16} className='text-rose-500' />}
                </span>
                {/* <Wrench height={13} width={13} className='ml-1 shrink-0 text-gray-400' /> */}
                <span className={`ml-1.5 text-sm font-medium shrink-0 ${failed ? 'text-rose-600 dark:text-rose-400' : 'text-gray-600 dark:text-foreground'}`}>
                    {title || name}
                </span>
                {lineSummary && (
                    <span className={`ml-2 text-xs truncate flex-1 ${failed ? 'text-rose-500 dark:text-rose-400' : 'text-gray-400 dark:text-muted-foreground'}`}>
                        {lineSummary}
                    </span>
                )}
                {!running && durationMs !== undefined && (
                    <span className='ml-2 text-[11px] text-gray-400 shrink-0'>
                        {durationMs < 1000 ? `${Math.round(durationMs)}ms` : `${(durationMs / 1000).toFixed(1)}s`}
                    </span>
                )}
                <span className='ml-1.5 shrink-0 text-gray-300 dark:text-muted-foreground group-hover:text-gray-500'>
                    {open ? <ChevronDown height={14} width={14} /> : <ChevronRight height={14} width={14} />}
                </span>
            </button>

            {/* expanded body: IN/OUT sections, each internally scrollable */}
            {open && (
                <div className='ml-5 pl-3 border-l border-gray-100 dark:border-border pb-1'>
                    {subSessions && <ForkSubSessionList subs={subSessions} />}
                    {args && <Section label='in'>{prettyJson(args)}</Section>}
                    {result !== undefined && <Section label={failed ? 'error' : 'out'} isError={failed}>{renderResult()}</Section>}
                    {args === undefined && result === undefined && text && (
                        <ReactMarkdown copyContentBtn={false} className='text-sm' showTableMenu={false}>
                            {text}
                        </ReactMarkdown>
                    )}
                    {running && !args && (
                        <div className='text-xs text-gray-400 py-1'>running…</div>
                    )}
                </div>
            )}
        </div>
    );
}
