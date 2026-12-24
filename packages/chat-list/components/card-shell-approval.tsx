/**
 * Approval card for server-side shell permission requests (approval.request
 * events). Shows the command, working directory, and risk reason; the user's
 * decision round-trips through POST /api/agent-loop/respond with
 * kind='approval'. Harness semantics: allow once, "don't ask again" (session
 * memory allow-run / persisted allow-always, hidden for destructive risk), or
 * reject — nothing runs unapproved.
 * @module components/card-shell-approval
 */

import React, { useState } from 'react';
import { respondAgentLoop } from 'chat-list/service/agent-loop';
import i18n from 'chat-list/locales/i18n';
import {
  Popover, PopoverTrigger, PopoverContent,
} from 'chat-list/components/ui/popover';

export interface ShellApprovalCardProps {
  sessionId: string;
  runId: string;
  callId: string;
  toolName: string;
  command: string;
  cwd: string;
  reason: string;
  risk: string;
  /** 「不再询问」将记住的二元前缀（服务端经豁免筛选；空 = 记不住） */
  prefixes?: string[];
  browserAction?: string;
  browserUrl?: string;
  /** User types in the page; this step is not executed by the agent. */
  browserSensitive?: boolean;
  /**
   * 服务端已结算的决策（approval.decision 事件持久化/回放）：恢复或回放
   * 的卡片直接显示终态，不再渲染可点击按钮（/respond 已结算）。
   */
  decision?: 'allowed' | 'rejected';
}

type DecisionState = 'waiting' | 'sending' | 'allowed' | 'rejected' | 'failed';

const riskColor: Record<string, string> = {
  destructive: '#c62828',
  network: '#ef6c00',
  system: '#6a1b9a',
  write: '#1565c0',
  unknown: '#546e7a',
};

export const ShellApprovalCard = ({
  sessionId, runId, callId, toolName, command, cwd, reason, risk, prefixes,
  browserAction, browserUrl, browserSensitive, decision,
}: ShellApprovalCardProps) => {
  const isBrowser = toolName.startsWith('browser_');
  const isSensitive = Boolean(browserSensitive);
  const summary = browserAction || command;
  const contextLine = browserUrl || cwd;
  // 本地交互状态；服务端已结算的 decision（恢复/回放的卡片）覆盖之，
  // 已结算的卡不可再点。
  const [localState, setLocalState] = useState<DecisionState>('waiting');
  const state: DecisionState = decision === 'allowed' || decision === 'rejected' ? decision : localState;
  const [error, setError] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);

  const decide = async (decision: 'allow-once' | 'allow-always' | 'allow-run' | 'reject') => {
    if (state !== 'waiting') return;
    setMenuOpen(false);
    setLocalState('sending');
    try {
      await respondAgentLoop({
        sessionId,
        runId,
        callId,
        content: decision,
        kind: 'approval',
      });
      setLocalState(decision === 'reject' ? 'rejected' : 'allowed');
    } catch (err: any) {
      setError(String(err?.message ?? err));
      setLocalState('failed');
    }
  };

  const t = (key: string, fallback: string) => i18n.t(`agent:approval.${key}`, fallback);

  // 下拉项里展示将记住的具体前缀；空数组（豁免命令）时提示记不住。
  const prefixNote = (prefixes && prefixes.length > 0)
    ? (
      <code className="text-xs text-gray-700 dark:text-foreground">
        {prefixes.join(' · ')}
      </code>
    )
    : (
      <span className="text-xs text-gray-400 dark:text-muted-foreground">
        {t('no_prefix_note', 'No rememberable prefix — you will still be asked')}
      </span>
    );

  return (
    <div className="rounded-lg border border-gray-200 bg-gray-50 p-2.5 text-xs leading-relaxed max-w-2xl dark:border-border dark:bg-secondary/80">
      <div className="flex items-center gap-2 mb-2">
        <strong className="text-gray-900 dark:text-foreground">
          🔒 {isSensitive
            ? t('browser_sensitive_title', 'Enter this yourself in the page')
            : isBrowser
              ? t('browser_title', 'Browser action needs approval')
              : t('title', 'Shell command needs approval')}
        </strong>
        {!isSensitive && (
          <span
            className="text-white rounded px-2 py-px text-xs"
            style={{ background: riskColor[risk] ?? '#1565c0' }}
          >
            {t(`risk.${risk}`, risk || 'review')}
          </span>
        )}
      </div>
      <pre className="my-0 mb-2 p-1.5 text-xs bg-slate-800 text-slate-100 rounded-md overflow-x-auto whitespace-pre-wrap break-words dark:bg-card">{summary}</pre>
      {contextLine ? (
        <div className="text-gray-600 dark:text-muted-foreground mb-1">
          <span className="text-gray-400 dark:text-muted-foreground">{isBrowser ? 'page:' : 'cwd:'}</span>{' '}
          <code className="text-xs text-gray-700 dark:text-foreground">{contextLine}</code>
        </div>
      ) : null}
      {reason && (
        <div className="text-gray-600 dark:text-muted-foreground mb-2.5">
          <span className="text-gray-400 dark:text-muted-foreground">{t('reason', 'Why')}:</span> {reason}
        </div>
      )}
      {state === 'waiting' && (
        <div className="flex gap-2 flex-wrap items-center">
          <button
            onClick={() => decide('allow-once')}
            className="px-3 py-1 rounded-md border border-green-700 bg-green-700 text-white cursor-pointer hover:bg-green-800 dark:border-green-600 dark:bg-green-700 dark:hover:bg-green-600"
          >
            ✓ {isSensitive
              ? t('browser_sensitive_continue', "I've entered it, continue")
              : t('allow_once', 'Allow')}
          </button>
          {isSensitive ? null : isBrowser ? (
            <button
              onClick={() => decide('allow-run')}
              className="px-3 py-1 rounded-md border border-orange-700 bg-white text-orange-700 cursor-pointer hover:bg-orange-50 dark:border-orange-500 dark:bg-transparent dark:text-orange-400 dark:hover:bg-orange-500/10"
            >
              📌 {t('browser_allow_session', "Don't ask again this session")}
            </button>
          ) : (
            <Popover open={menuOpen} onOpenChange={setMenuOpen}>
              <PopoverTrigger asChild>
                <button
                  className="px-3 py-1 rounded-md border border-orange-700 bg-white text-orange-700 cursor-pointer hover:bg-orange-50 dark:border-orange-500 dark:bg-transparent dark:text-orange-400 dark:hover:bg-orange-500/10"
                >
                  📌 {t('no_more_ask', "Don't ask again")} ▾
                </button>
              </PopoverTrigger>
              <PopoverContent
                side="bottom"
                align="start"
                sideOffset={4}
                className="w-64 p-0 rounded-md border-gray-200 dark:border-border"
              >
                <button
                  onClick={() => decide('allow-run')}
                  className="block w-full text-left px-3 py-1.5 rounded-t-md cursor-pointer hover:bg-orange-50 dark:hover:bg-orange-500/10"
                >
                  <div className="text-xs text-orange-700 dark:text-orange-400">{t('allow_run', "Don't ask again in this session")}</div>
                  <div className="text-xs text-gray-400 dark:text-muted-foreground">{t('allow_run_scope', 'All commands in this session skip approval')}</div>
                </button>
                {risk !== 'destructive' && (
                  <button
                    onClick={() => decide('allow-always')}
                    className="block w-full text-left px-3 py-1.5 rounded-b-md border-t border-gray-100 cursor-pointer hover:bg-blue-50 dark:border-border/60 dark:hover:bg-blue-500/10"
                  >
                    <div className="text-xs text-blue-700 dark:text-blue-400">{t('allow_always', 'Always allow this prefix')}</div>
                    <div className="mb-0.5">{prefixNote}</div>
                    <div className="text-xs text-gray-400 dark:text-muted-foreground">{t('allow_always_scope', 'Saved permanently, across tasks')}</div>
                  </button>
                )}
              </PopoverContent>
            </Popover>
          )}
          <button
            onClick={() => decide('reject')}
            className="px-3 py-1 rounded-md border border-red-700 bg-white text-red-700 cursor-pointer hover:bg-red-50 dark:border-red-500 dark:bg-transparent dark:text-red-400 dark:hover:bg-red-500/10"
          >
            ✕ {isSensitive ? t('browser_sensitive_cancel', 'Cancel') : t('reject', 'Reject')}
          </button>
        </div>
      )}
      {state === 'sending' && <div className="text-gray-400 dark:text-muted-foreground">{t('sending', 'Sending decision…')}</div>}
      {(state === 'allowed' || state === 'rejected') && (
        <div className={state === 'allowed' ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'}>
          {state === 'allowed'
            ? (isSensitive
              ? t('browser_sensitive_continued', 'Continuing — the agent did not type or click this step.')
              : isBrowser
                ? t('browser_allowed', 'Approved — browser action executed.')
                : t('allowed', 'Approved — command executed.'))
            : (isSensitive
              ? t('browser_sensitive_cancelled', 'Cancelled — the agent did not type or click this step.')
              : isBrowser
                ? t('browser_rejected', 'Rejected — browser action was not executed.')
                : t('rejected', 'Rejected — command was not executed.'))}
        </div>
      )}
      {state === 'failed' && (
        <div className="text-red-700 dark:text-red-400">
          {t('failed', 'Failed to deliver the decision')}{error ? `: ${error}` : ''}
        </div>
      )}
    </div>
  );
};

export default ShellApprovalCard;
