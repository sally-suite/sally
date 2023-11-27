import { IChatPlugin } from "chat-list/types/plugin";
import { useEffect, useState } from "react";
import { QuickReplyItem } from "chat-list/types/message";
import React from "react";

export const useQuickReplies = (
  plugin: IChatPlugin,
  input: string,
  typing: boolean,
  defaultQuickReplies: QuickReplyItem[] = [],
  mute: boolean
) => {
  const [replies, setReplies] = useState([]);

  function updateReplies() {
    if (input === "/") {
      setReplies(defaultQuickReplies);
      return;
    }
    if (!plugin) {
      setReplies(defaultQuickReplies);
      return;
    }
    const list = plugin.quickReplies(input);
    if (list) {
      setReplies(list);
    }
  }
  useEffect(() => {
    updateReplies();
  }, [input, plugin]);
  // if (typing) {
  //   return {
  //     replies: [
  //       {
  //         action: "abort",
  //         // icon: "close-circle",
  //         name: mute ? "Unmute" : 'Mute',
  //       },
  //     ],
  //   };
  // }
  return {
    replies: [
      {
        action: "abort",
        // icon: "close-circle",
        // title: 'Click here to mute in case of an infinite loop of agent chat.',
        name: mute ? <span>Unmute</span> : <span title="Click here to mute in case of an infinite loop of agent chat.">Mute</span>,
      },
    ].concat(replies),
  };
};
