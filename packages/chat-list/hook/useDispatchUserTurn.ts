import { useCallback, useRef } from 'react';
import { IChatMessage } from 'chat-list/types/message';
import { IChatPlugin } from 'chat-list/types/plugin';
import { IUserState } from 'chat-list/types/user';
import {
  dispatchUserMessage,
  RunPublishIntent,
  UserTurnResult,
} from 'chat-list/service/dispatch-user-message';

export type DispatchUserTurnDeps = {
  getPlugin: () => IChatPlugin | null | undefined;
  getMute: () => boolean;
  setMute: (mute: boolean) => void;
  setTyping: (typing: boolean) => void;
  setAgentActivity?: (label: string | null) => void;
  appendMsg: (message: IChatMessage) => void;
  sendMsg: (message: IChatMessage) => void | Promise<void>;
  setUserState: (state: Partial<IUserState>) => void;
};

export function useDispatchUserTurn(deps: DispatchUserTurnDeps) {
  const depsRef = useRef(deps);
  depsRef.current = deps;

  const runUserTurn = useCallback(
    async (
      message: IChatMessage,
      intent: RunPublishIntent,
      helpers: { isDispatchPaused: () => boolean }
    ): Promise<UserTurnResult> => {
      const d = depsRef.current;
      return dispatchUserMessage({
        message,
        intent,
        isDispatchPaused: helpers.isDispatchPaused,
        getPlugin: d.getPlugin,
        mute: d.getMute(),
        setMute: d.setMute,
        setTyping: d.setTyping,
        setAgentActivity: d.setAgentActivity,
        appendMsg: d.appendMsg,
        sendMsg: d.sendMsg,
        setUserState: d.setUserState,
      });
    },
    []
  );

  return runUserTurn;
}
