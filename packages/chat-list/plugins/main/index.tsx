import { QuickReplyItemProps } from "@chatui/core";
import { ChatPluginBase, IChatPlugin, IModelConfig } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
import { ChatState } from "chat-list/store/chatContext";
import CardMenu from "chat-list/components/card-menu";
import React from "react";
import { buildMainMessages, buildSystemMessage, parseNextTask } from "./util";
import { IMessageBody } from "chat-list/types/chat";
import { buildChatMessages, buildPluginFunctions } from "chat-list/service/chat";
import { buildChatMessage } from "chat-list/utils/chat";
import { search } from "chat-list/service/search";
import introduce from './promps/introduce.md'
/**
 * Main service, task split ,plan
 */
export class Main extends ChatPluginBase implements IChatPlugin {
  name = "Chat with GPT";
  icon = "smile";
  // model = null;
  action = "/";
  placeholder = "Chat with me Or @ agent to help you.";
  description = "Chat with GPT";
  introduce = introduce;
  accept = {
    // 'image/png': ['.png'],
    // 'image/jpeg': ['.jpg', '.jpeg'],
    'text/pdf': ['.pdf'],
    'text/plain': ['.txt', '.md'],
    'application/msword': ['.doc', '.docx'],
  };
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
  buildContextMessage = (keyword: string) => {
    const { messages } = this.context;
    const msgs = messages.filter(p => p.content && typeof p.content == 'string').map((p) => {
      if (p.content.length < 1000) {
        return {
          role: p.role,
          content: p.content
        }
      }
      const result = search(keyword, p.content);
      return {
        role: p.role,
        content: result || p.content
      };
    });
    return msgs;
  }
  onReceive = async (message: IChatMessage) => {
    const { setTyping, messages, plugin, mode, plugins, chat, appendMsg, sendMsg } = this.context;
    const text = message.content as string;
    // no plugin ,chat with GPT
    setTyping(true);
    const msgs = await buildChatMessages(
      messages,
      'user',
      '',
      `You are Sally, user's assistant. Help the user to call the appropriate functions, if there are no appropriate functions, you don't have to call them, output your answer with markdown format.`
    );
    // add use intent analyze here
    if (mode === 'plugin') {
      if (message.type !== 'text') {
        return;
      }
      const functions = buildPluginFunctions(plugins);
      const result = await chat({
        messages: msgs,
        temperature: 0.7,
        functions,
      });
      if (result.function_call) {
        const name = result.function_call.name;
        const plg = plugins.find((p) => p.action === name);
        if (plg) {
          sendMsg(this.buildChatMessage(`@${plg.action} \n ${text}`, 'text'))
        } else {
          appendMsg(this.buildChatMessage(result.content));
        }
      } else {
        appendMsg(this.buildChatMessage(result.content));
      }
    } else {
      if (message.type !== 'text') {
        return;
      }
      const res: any = this.buildContextMessage(message.content);

      const result = await chat({
        messages: res,
        temperature: 0.7,
      });
      const msg = this.buildChatMessage(result?.content);
      let newMsg = msg;
      if (plugin && plugin.transfer) {
        newMsg = await plugin.transfer(msg);
        if (newMsg) {
          appendMsg(newMsg);
        }
      } else {
        appendMsg(newMsg);
      }
    }
    setTyping(false);
  };
}

export default new Main();
