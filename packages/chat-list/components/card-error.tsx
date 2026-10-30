/**
 * Error card for agent-loop failures (`error` events / run exceptions). Shows
 * the localized error text with the {{message}} variable interpolated, plus a
 * next-step action: a retry button that re-sends the failed user input through
 * the normal send path (same mechanism as mdflow buttons → sendMsg).
 * @module components/card-error
 */

import React, { useContext } from 'react';
import { ChatContext } from 'chat-list/store/chatContext';
import { UserContext } from 'chat-list/store/userContext';
import { buildChatMessage } from 'chat-list/utils/chat';
import i18n from 'chat-list/locales/i18n';
import { getDocumentSession } from 'chat-list/utils/document-session';
import { enrichDocumentOutboundUserMessage } from 'chat-list/utils/document-outbound-message.enter';
import { senderFromAuthorEmail } from 'chat-list/utils/document-message-author';

export interface CardErrorProps {
  /** Error message interpolated into the {{message}} placeholder. */
  message?: string;
  /** i18n key carrying the {{message}} placeholder (agent:agent_loop.*). */
  i18nKey?: string;
  /** Fallback template used when the locale entry is missing. */
  fallback?: string;
  /**
   * The original user input of the failed run. When set, the card shows a
   * "Retry" button that re-sends it as a new user message.
   */
  retryText?: string;
}

export const CardError = ({ message, i18nKey = 'agent_loop.error', fallback, retryText }: CardErrorProps) => {
  const { sendMsg } = useContext(ChatContext);
  const { user } = useContext(UserContext);
  const msg = String(message ?? 'unknown');
  const text = i18n.t(`agent:${i18nKey}`, {
    message: msg,
    defaultValue: fallback || `Agent error: ${msg}`,
  });

  const retry = () => {
    if (!retryText || !sendMsg) return;
    const session = getDocumentSession();
    const base = buildChatMessage(retryText, 'text', 'user');
    if (session) {
      const from = user?.email ? senderFromAuthorEmail(user.email) : undefined;
      sendMsg(
        enrichDocumentOutboundUserMessage(
          buildChatMessage(retryText, 'text', 'user', from),
          {
            userEmail: user?.email,
            userName: user?.username,
            implicitIntent: 'retry',
          },
        ),
      );
      return;
    }
    sendMsg(base);
  };

  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-[13px] leading-relaxed max-w-[640px] dark:border-red-900 dark:bg-red-950/60">
      <div className="flex items-start gap-2">
        <span aria-hidden>⛔</span>
        <div className="flex-1 min-w-0">
          <div className="text-red-800 dark:text-red-300 break-words whitespace-pre-wrap">{text}</div>
          <div className="text-red-600/80 dark:text-red-400/80 mt-1.5">
            {i18n.t('agent:agent_loop.error_hint', 'If retrying keeps failing, check your network or model config, or start a new conversation.')}
          </div>
          {retryText && sendMsg && (
            <div className="mt-2.5">
              <button
                onClick={retry}
                className="px-3.5 py-1 rounded-md border border-red-700 bg-white text-red-700 cursor-pointer hover:bg-red-50 dark:border-red-500 dark:bg-transparent dark:text-red-400 dark:hover:bg-red-500/10"
              >
                🔁 {i18n.t('agent:agent_loop.error_retry', 'Retry')}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CardError;