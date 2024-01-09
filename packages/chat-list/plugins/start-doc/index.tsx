import { QuickReplyItemProps } from "@chatui/core";
import { ChatPluginBase, IChatPlugin, IModelConfig } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
import { ChatState } from "chat-list/store/chatContext";
import CardMenu from "chat-list/components/card-menu-doc";
import React from "react";
import { buildIntroPrompt, buildStartMessages } from "./util";
import { IMessageBody } from "chat-list/types/chat";
import { Book } from "lucide-react";
export class Start extends ChatPluginBase implements IChatPlugin {
  context: ChatState;
  onQuickReply: (quickReply: QuickReplyItemProps) => void;
  name = "Introduce Doc Chat for you";
  icon = Book;
  model: IModelConfig = {
    temperature: 0,
    prompt: buildIntroPrompt(),
  };
  action = "start";
  placeholder = "Tell me your requirements";
  description = "Tell you how to use this tool.";
  instruction = 'Tell you how to use this tool.'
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
    const messages = (await buildStartMessages(
      message.content as string
    )) as IMessageBody[];
    const { content } = await this.context.chat({ messages, temperature: 0 });
    const newMsg = this.buildChatMessage(content);
    this.sendMsg(newMsg);
    return;
  };
}

export default new Start();
