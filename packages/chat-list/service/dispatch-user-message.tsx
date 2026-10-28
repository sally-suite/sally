import React from 'react';
import { IChatMessage } from 'chat-list/types/message';
import { IChatPlugin } from 'chat-list/types/plugin';
import { buildChatMessage } from 'chat-list/utils/chat';
import { logEvent } from 'chat-list/service/log';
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
  appendMsg: (message: IChatMessage) => void;
  sendMsg: (message: IChatMessage) => void | Promise<void>;
  setUserState: (state: { isAuthenticated: boolean }) => void;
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
      setUserState({ isAuthenticated: false });
    } else if (err?.message) {
      appendMsg(buildChatMessage(`${err.message}`, 'text'));
    }
    return 'completed';
  } finally {
    setTyping(false);
  }
}
