import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import useChatState from 'chat-list/hook/useChatState';
import { chatHomePath } from 'chat-list/utils/chat-project-path';

/** Start a fresh chat and navigate to the project home route. */
export function useNewChatSession(onAfter?: () => void) {
  const navigate = useNavigate();
  const { newChat, currentProject } = useChatState();

  return useCallback(() => {
    newChat?.();
    navigate(chatHomePath(currentProject?.id ?? 0));
    onAfter?.();
  }, [newChat, navigate, currentProject?.id, onAfter]);
}