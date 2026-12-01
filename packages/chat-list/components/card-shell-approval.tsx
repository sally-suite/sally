/**
 * Approval card for server-side shell permission requests (approval.request
 * events). Shows the command, working directory, and risk reason; the user's
 * decision round-trips through POST /api/agent-loop/respond with
 * kind='approval'. Harness semantics: allow once, always allow (persisted as
 * a per-user command-prefix rule), or reject — nothing runs unapproved.
 * @module components/card-shell-approval
 */

import React, { useState } from 'react';
import { respondAgentLoop } from 'chat-list/service/agent-loop';
import i18n from 'chat-list/locales/i18n';

export interface ShellApprovalCardProps {
  sessionId: string;
  runId: string;
  callId: string;
  toolName: string;
  command: string;
  cwd: string;
  reason: string;
  risk: string;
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
  sessionId, runId, callId, toolName, command, cwd, reason, risk,
}: ShellApprovalCardProps) => {
  const [state, setState] = useState<DecisionState>('waiting');
  const [error, setError] = useState('');

  const decide = async (decision: 'allow-once' | 'allow-always' | 'allow-run' | 'reject') => {
    if (state !== 'waiting') return;
    setState('sending');
    try {
      await respondAgentLoop({
        sessionId,
        runId,
        callId,
        content: decision,
        kind: 'approval',
      });
      setState(decision === 'reject' ? 'rejected' : 'allowed');
    } catch (err: any) {
      setError(String(err?.message ?? err));
      setState('failed');
    }
  };

  const t = (key: string, fallback: string) => i18n.t(`agent:approval.${key}`, fallback);

  return (
    <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-[0.8125rem] leading-relaxed max-w-[640px] dark:border-border dark:bg-secondary/80">
      <div className="flex items-center gap-2 mb-2">
        <strong className="text-gray-900 dark:text-foreground">🔒 {t('title', 'Shell command needs approval')}</strong>
        <span
          className="text-white rounded px-2 py-px text-[11px]"
          style={{ background: riskColor[risk] ?? '#1565c0' }}
        >
          {t(`risk.${risk}`, risk || 'review')}
        </span>
      </div>
      <pre className="my-0 mb-2 p-2 bg-slate-800 text-slate-100 rounded-md overflow-x-auto whitespace-pre-wrap break-words dark:bg-card">{command}</pre>
      <div className="text-gray-600 dark:text-muted-foreground mb-1">
        <span className="text-gray-400 dark:text-muted-foreground">cwd:</span>{' '}
        <code className="text-xs text-gray-700 dark:text-foreground">{cwd}</code>
      </div>
      {reason && (
        <div className="text-gray-600 dark:text-muted-foreground mb-2.5">
          <span className="text-gray-400 dark:text-muted-foreground">{t('reason', 'Why')}:</span> {reason}
        </div>
      )}
      {state === 'waiting' && (
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => decide('allow-once')}
            className="px-3.5 py-1 rounded-md border border-green-700 bg-green-700 text-white cursor-pointer hover:bg-green-800 dark:border-green-600 dark:bg-green-700 dark:hover:bg-green-600"
          >
            ✓ {t('allow_once', 'Allow once')}
          </button>
          <button
            onClick={() => decide('allow-run')}
            className="px-3.5 py-1 rounded-md border border-orange-700 bg-white text-orange-700 cursor-pointer hover:bg-orange-50 dark:border-orange-500 dark:bg-transparent dark:text-orange-400 dark:hover:bg-orange-500/10"
          >
            📌 {t('allow_run', 'No more approvals for this task')}
          </button>
          {/* Always allow (persisted allow-list rule) hidden: three buttons only.
          <button
            onClick={() => decide('allow-always')}
            className="px-3.5 py-1 rounded-md border border-blue-700 bg-white text-blue-700 cursor-pointer hover:bg-blue-50 dark:border-blue-500 dark:bg-transparent dark:text-blue-400 dark:hover:bg-blue-500/10"
          >
            🔁 {t('allow_always', 'Always allow this command')}
          </button>
          */}
          <button
            onClick={() => decide('reject')}
            className="px-3.5 py-1 rounded-md border border-red-700 bg-white text-red-700 cursor-pointer hover:bg-red-50 dark:border-red-500 dark:bg-transparent dark:text-red-400 dark:hover:bg-red-500/10"
          >
            ✕ {t('reject', 'Reject')}
          </button>
        </div>
      )}
      {state === 'sending' && <div className="text-gray-400 dark:text-muted-foreground">{t('sending', 'Sending decision…')}</div>}
      {(state === 'allowed' || state === 'rejected') && (
        <div className={state === 'allowed' ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'}>
          {state === 'allowed'
            ? t('allowed', 'Approved — command executed.')
            : t('rejected', 'Rejected — command was not executed.')}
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
