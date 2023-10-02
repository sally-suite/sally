import { useEffect, useState } from "react";
import { search } from "chat-list/service/search";
import { ActionType } from "chat-list/config/commands";
export const useQuickReplies = (input: string, typing: boolean) => {
  const [replies, setReplies] = useState([]);
  function updateReplies() {
    const list = search(input);
    if (list) {
      setReplies(list);
    }
  }
  useEffect(() => {
    updateReplies();
  }, [input]);
  if (typing) {
    return {
      replies: [
        {
          action: ActionType.abort,
          icon: "close-circle",
          name: "Stop generating",
        },
      ],
    };
  }
  return {
    replies,
  };
};
