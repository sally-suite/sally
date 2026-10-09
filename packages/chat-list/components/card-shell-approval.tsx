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
};

export const ShellApprovalCard = ({
  sessionId, runId, callId, toolName, command, cwd, reason, risk,
}: ShellApprovalCardProps) => {
  const [state, setState] = useState<DecisionState>('waiting');
  const [error, setError] = useState('');

  const decide = async (decision: 'allow-once' | 'allow-always' | 'reject') => {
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
    <div style={{
      border: '1px solid #e0e0e0', borderRadius: 8, padding: 12,
      background: '#fafafa', maxWidth: 640, fontSize: 13, lineHeight: 1.5,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <strong>🔒 {t('title', 'Shell command needs approval')}</strong>
        <span style={{
          color: '#fff', background: riskColor[risk] ?? '#1565c0',
          borderRadius: 4, padding: '1px 8px', fontSize: 11,
        }}>
          {t(`risk.${risk}`, risk || 'review')}
        </span>
      </div>
      <pre style={{
        margin: '0 0 8px', padding: 8, background: '#263238', color: '#eceff1',
        borderRadius: 6, overflowX: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-word',
      }}>{command}</pre>
      <div style={{ color: '#616161', marginBottom: 4 }}>
        <span style={{ color: '#9e9e9e' }}>cwd:</span>{' '}
        <code style={{ fontSize: 12 }}>{cwd}</code>
      </div>
      {reason && (
        <div style={{ color: '#616161', marginBottom: 10 }}>
          <span style={{ color: '#9e9e9e' }}>{t('reason', 'Why')}:</span> {reason}
        </div>
      )}
      {state === 'waiting' && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            onClick={() => decide('allow-once')}
            style={{
              padding: '5px 14px', borderRadius: 6, border: '1px solid #2e7d32',
              background: '#2e7d32', color: '#fff', cursor: 'pointer',
            }}
          >
            ✓ {t('allow_once', 'Allow once')}
          </button>
          <button
            onClick={() => decide('allow-always')}
            style={{
              padding: '5px 14px', borderRadius: 6, border: '1px solid #1565c0',
              background: '#fff', color: '#1565c0', cursor: 'pointer',
            }}
          >
            🔁 {t('allow_always', 'Always allow this command')}
          </button>
          <button
            onClick={() => decide('reject')}
            style={{
              padding: '5px 14px', borderRadius: 6, border: '1px solid #c62828',
              background: '#fff', color: '#c62828', cursor: 'pointer',
            }}
          >
            ✕ {t('reject', 'Reject')}
          </button>
        </div>
      )}
      {state === 'sending' && <div style={{ color: '#9e9e9e' }}>{t('sending', 'Sending decision…')}</div>}
      {(state === 'allowed' || state === 'rejected') && (
        <div style={{ color: state === 'allowed' ? '#2e7d32' : '#c62828' }}>
          {state === 'allowed'
            ? t('allowed', 'Approved — command executed.')
            : t('rejected', 'Rejected — command was not executed.')}
        </div>
      )}
      {state === 'failed' && (
        <div style={{ color: '#c62828' }}>
          {t('failed', 'Failed to deliver the decision')}{error ? `: ${error}` : ''}
        </div>
      )}
    </div>
  );
};

export default ShellApprovalCard;
