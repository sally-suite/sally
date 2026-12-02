import React from 'react';
import { IChatMessage } from 'chat-list/types/message';
import { IChatPlugin } from 'chat-list/types/plugin';
import { IUserState } from 'chat-list/types/user';
import { buildChatMessage } from 'chat-list/utils/chat';
import { logEvent } from 'chat-list/service/log';
import i18n from 'chat-list/locales/i18n';
import CardMute from 'chat-list/components/card-mute';

export type UserTurnResult = 'completed' | 'cancelled' | 'muted';

export type RunPublishIntent = 'drain' | 'manual';

export type DispatchUserMessageParams = {
  message: IChatMessage;
  intent: RunPublishIntent;
  isDispatchPaused: () => boolean;
  getPlugin: () => IChatPlugin | null | undefined;
  mute: boolean;
  setMute: (mute: boolean) => void;
  setTyping: (typing: boolean) => void;
  setAgentActivity?: (label: string | null) => void;
  appendMsg: (message: IChatMessage) => void;
  sendMsg: (message: IChatMessage) => void | Promise<void>;
  setUserState: (state: Partial<IUserState>) => void;
};

export async function dispatchUserMessage(
  params: DispatchUserMessageParams
): Promise<UserTurnResult> {
  const {
    message,
    intent,
    isDispatchPaused,
    getPlugin,
    mute,
    setMute,
    setTyping,
    setAgentActivity,
    appendMsg,
    sendMsg,
    setUserState,
  } = params;

  const plugin = getPlugin();
  if (!plugin) {
    return 'cancelled';
  }

  try {
    setTyping(true);
    setAgentActivity?.(i18n.t('chat.agentActivity.waitingResponse'));
    if (mute) {
      appendMsg(
        buildChatMessage(
          (
            <CardMute
              message={message}
              onContinue={() => {
                setMute(false);
                void sendMsg(message);
              }}
            />
          ),
          'card'
        )
      );
      return 'muted';
    }

    await plugin.onReceive(message);

    if (intent === 'manual') {
      return 'completed';
    }
    if (isDispatchPaused()) {
      return 'cancelled';
    }
    return 'completed';
  } catch (e: unknown) {
    const err = e as { name?: string; code?: number; message?: string };
    if (err?.name === 'AbortError') {
      return 'cancelled';
    }
    console.error(e);
    logEvent('exception', {
      agent: plugin.action,
      message: err?.message,
    });
    if (err?.code === 401) {
      // 401 branching: a Sally-cloud request fails with 401 when there is no
      // online activation token (desk server chat_proxy). Degrade only the
      // Sally license — local mode stays authenticated. Other 401s (e.g. a
      // misconfigured local model key) just surface the error message.
      if (typeof err?.message === 'string' && /activation token|activate online/i.test(err.message)) {
        setUserState({ hasSallyLicense: false });
        appendMsg(buildChatMessage(`${err.message}`, 'text'));
      } else if (err?.message) {
        appendMsg(buildChatMessage(`${err.message}`, 'text'));
      } else {
        setUserState({ isAuthenticated: false });
      }
    } else if (err?.message) {
      appendMsg(buildChatMessage(`${err.message}`, 'text'));
    }
    return 'completed';
  } finally {
    setAgentActivity?.(null);
    setTyping(false);
  }
}
