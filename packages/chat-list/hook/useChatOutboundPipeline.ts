import { useCallback, useRef, type MutableRefObject } from 'react';
import { IChatMessage } from 'chat-list/types/message';
import { IChatPlugin, IChatStatus } from 'chat-list/types/plugin';
import { IUserState } from 'chat-list/types/user';
import { useDispatchUserTurn } from 'chat-list/hook/useDispatchUserTurn';
import { useOutboundMessageQueue } from 'chat-list/hook/useOutboundMessageQueue';

export type UseChatOutboundPipelineOptions = {
  status: IChatStatus;
  typing: boolean;
  mute: boolean;
  setMute: (mute: boolean) => void;
  setTyping: (typing: boolean) => void;
  setStatus: (status: IChatStatus) => void;
  setAgentActivity?: (label: string | null) => void;
  appendMsg: (message: IChatMessage) => void;
  setUserState: (state: Partial<IUserState>) => void;
  getPlugin: () => IChatPlugin | null | undefined;
  getPlugins: () => IChatPlugin[];
  commitUserMessageRef: MutableRefObject<
    (message: IChatMessage) => void | Promise<void>
  >;
};

export function useChatOutboundPipeline(options: UseChatOutboundPipelineOptions) {
  const {
    status,
    typing,
    mute,
    setMute,
    setTyping,
    setStatus,
    setAgentActivity,
    appendMsg,
    setUserState,
    getPlugin,
    getPlugins,
    commitUserMessageRef,
  } = options;

  const sendMsgRef = useRef<(message: IChatMessage) => Promise<void>>(async () => { });
  const muteRef = useRef(mute);
  muteRef.current = mute;

  const runUserTurn = useDispatchUserTurn({
    getPlugin,
    getMute: () => muteRef.current,
    setMute,
    setTyping,
    appendMsg,
    sendMsg: (message) => sendMsgRef.current(message),
    setUserState,
  });

  const {
    outboundQueue,
    dispatch: dispatchOutboundMessage,
    executeOutboundMessage,
    removeOutboundMessage,
    pauseDispatch,
    resumeDispatch,
    clearOutboundQueue,
    outboundDispatchPaused,
  } = useOutboundMessageQueue({
    runUserTurn,
    onBeforePublish: (message) => commitUserMessageRef.current(message),
    status,
    typing,
  });

  const bindSendMsg = useCallback((sendMsg: (message: IChatMessage) => Promise<void>) => {
    sendMsgRef.current = sendMsg;
  }, []);

  const stopAgent = useCallback(() => {
    pauseDispatch();
    try {
      getPlugins().forEach((plg) => {
        plg.stop();
      });
      getPlugin()?.stop();
    } catch (e) {
      console.log(e);
    }
    setAgentActivity?.(null);
    setTyping(false);
    setStatus('done');
  }, [getPlugin, getPlugins, pauseDispatch, setAgentActivity, setStatus, setTyping]);

  return {
    outboundQueue,
    dispatchOutboundMessage,
    executeOutboundMessage,
    removeOutboundMessage,
    resumeOutboundQueue: resumeDispatch,
    outboundDispatchPaused,
    clearOutboundQueue,
    stopAgent,
    bindSendMsg,
  };
}
