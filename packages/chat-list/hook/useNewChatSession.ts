import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { chatHomePath } from 'chat-list/utils/chat-project-path';

/** Start a fresh chat and navigate to the project home route. */
export function useNewChatSession(onAfter?: () => void) {
  const navigate = useNavigate();
  const currentProject = useProjectStore((s) => s.currentProject);
  const newChat = chatActions.newChat;

  return useCallback(() => {
    newChat?.();
    navigate(chatHomePath(currentProject?.id ?? 0));
    onAfter?.();
  }, [newChat, navigate, currentProject?.id, onAfter]);
}