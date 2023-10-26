import { QuickReplyItemProps } from "@chatui/core";
import { ChatPluginBase, IChatPlugin, IModelConfig } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
import { ChatState } from "chat-list/store/chatContext";
import CardMenu from "chat-list/components/card-menu";
import React from "react";
import { buildMainMessages, parseNextTask } from "./util";
import { IMessageBody } from "chat-list/types/chat";

/**
 * Main service, task split ,plan
 */
export class Main extends ChatPluginBase implements IChatPlugin {
  context: ChatState;
  onQuickReply: (quickReply: QuickReplyItemProps) => void;
  name = "Introduce Sheet Chat for you";
  icon = "smile";
  // model = null;
  action = "main";
  placeholder = "Tell me your requirements";
  description = "Task splitting and distribution.";
  introduce = () => {
    return <CardMenu />;
  };
  quickReplies = (input: string) => {
    return [] as QuickReplyItemProps[];
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  onReceive = async (message: IChatMessage) => {
    const messages = this.context.messages || [];
    const plugins = this.context.plugins || [];
    const msgs = (await buildMainMessages(
      messages,
      message.content,
      plugins
    )) as IMessageBody[];

    const { content } = await this.context.chat({ messages: msgs, temperature: 0 });
    const nextTask = parseNextTask(content);
    if (nextTask) {
      const newMsg = this.buildChatMessage(nextTask.requirement, 'text', nextTask.name);
      this.sendMsg(newMsg);
    } else {
      this.sendMsg(this.buildChatMessage("Done", 'text'));
    }
    return;
  };
}

export default new Main();
