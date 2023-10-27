import { QuickReplyItemProps } from "@chatui/core";
import { ChatPluginBase, IChatPlugin, IModelConfig } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
import { ChatState } from "chat-list/store/chatContext";
import CardMenu from "chat-list/components/card-menu";
import React from "react";
import { buildMainMessages, buildSystemMessage, parseNextTask } from "./util";
import { IMessageBody } from "chat-list/types/chat";

/**
 * Main service, task split ,plan
 */
export class Main extends ChatPluginBase implements IChatPlugin {
  context: ChatState;
  onQuickReply: (quickReply: QuickReplyItemProps) => void;
  name = "Leader";
  icon = "smile";
  // model = null;
  action = "leader";
  placeholder = "Tell me your requirements";
  description = "Task splitting and distribution.";
  introduce = `Tell me what you need, and I'll coordinate with the agent to get it done.`;
  quickReplies = (input: string) => {
    return [] as QuickReplyItemProps[];
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  conversationMemory: IMessageBody[] = [];
  currentTask: { name: string, requirement: string };
  step = 0;
  nextTask = async (input: string) => {
    const { content } = await this.context.chat({ messages: this.conversationMemory, temperature: 0.8 });
    const tasks = parseNextTask(content);
    if (tasks && tasks.length > 0) {
      this.currentTask = tasks[0];
      console.log('task', this.currentTask.name, this.currentTask.requirement);
      this.conversationMemory.push({
        role: 'assistant',
        content: content
      })
      const newMsg = this.buildChatMessage(this.currentTask.requirement, 'text', this.currentTask.name);
      this.sendMsg(newMsg);
    } else {
      this.currentTask = null;
      this.conversationMemory = [];
      this.sendMsg(this.buildChatMessage('Done', 'text'));
    }
  }
  onReceive = async (message: IChatMessage) => {
    // 接收用户的任务，拆解任务，然后派发任务给Agent
    // 接收Agent的执行结果，派发任务给下一个Agent
    // 检查执行结果，FINISH 以后，清理context，给用户结果消息

    const { content: input, role } = message;
    const plugins = this.context.plugins || [];

    if (!role || role == 'user') {
      // receive use info
      this.conversationMemory = [];
      this.step = 0;
      this.conversationMemory.push(buildSystemMessage(input as string, plugins));
      this.nextTask('');
    } else if (role === 'assistant') {
      if (input && this.currentTask) {
        this.conversationMemory.push({
          role: 'user',
          // content: `exec :${this.currentTask.name}, result:${input},return next task in json format.`
          content: `Execute ${++this.step} task ${this.currentTask.requirement}, the result is ${input}, bring the result to the next task, return new task list, the task format refers to the previous task.`
        });
      }
      this.nextTask(input as string);
    }
    return;
  };
}

export default new Main();
