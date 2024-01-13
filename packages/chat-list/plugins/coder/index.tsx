import { QuickReplyItemProps } from "@chatui/core";
import { ChatPluginBase, IChatPlugin } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
import { ITask } from "chat-list/types/task";
import { Code2 } from "lucide-react";
import introduce from './promps/introduce.md'
import systemPrompt from './promps/system.md'
import { extractCodeFromMd } from "chat-list/utils";
import CardScript from 'chat-list/components/card-script';
import React from "react";
import instruction from './promps/instruction.md';
import CoderRender from 'chat-list/components/render-coder';
/**
 * Code generation and run it in Google Apps Script
 */
export class Code extends ChatPluginBase implements IChatPlugin {
  name = "Coder";
  icon = Code2;
  // model = null;
  action = "coder";
  placeholder = "Tell me your tasks";
  description = "Code generation and run it in Google Apps Script.";
  instruction = instruction;
  introduce = introduce;
  quickReplies = (input: string) => {
    return [] as QuickReplyItemProps[];
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  // conversationMemory: IMessageBody[] = [];
  currentTask: ITask;
  taskList: ITask[] = [];
  step = 0;
  round = 10;
  retries: any = {};

  onReceive = async (message: IChatMessage) => {
    const { content = '' } = await this.chat(systemPrompt);
    const code = extractCodeFromMd(content);
    if (code) {
      this.sendMsg(this.buildChatMessage(<CardScript script={code} />, 'card', message?.from?.name, 'assistant', content))
    } else {
      this.sendMsg(this.buildChatMessage(content, 'text', message?.from?.name, 'assistant'))
    }
    return
  };
  render = () => {
    return (
      <CoderRender />
    )
  }
}

export default new Code();
