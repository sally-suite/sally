import React from 'react';
import { QuickReplyItemProps } from '@chatui/core';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { search } from 'chat-list/service/format';
import { IChatMessage } from 'chat-list/types/message';
import introduce from './prompts/introduce.md'
import FormatCreate from 'chat-list/components/card-format';
import { ChatState } from 'chat-list/store/chatContext';
import { buildExtractMessage, buildFormatPrompt } from './util';
import { IMessageBody } from 'chat-list/types/chat';
import { Table } from 'lucide-react'
export class Format extends ChatPluginBase implements IChatPlugin {
  context: ChatState;
  name = 'Format';
  icon = Table;
  model = async () => {
    const prompt = await buildFormatPrompt();
    return {
      temperature: 0.5,
      prompt: prompt,
    };
  };
  action = 'format';
  description = 'Convert messy data into organized tables and add it to Sheets.';
  introduce = introduce;
  accept = {
    // 'image/png': ['.png'],
    // 'image/jpeg': ['.jpg', '.jpeg'],
    'text/pdf': ['.pdf'],
    'text/plain': ['.txt'],
    'application/msword': ['.doc', '.docx'],
  }
  quickReplies = (input: string) => {
    return []
  };
  onQuickReply = (item: QuickReplyItemProps) => {
    return;
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return;
  };
  onReceive = async (message: IChatMessage) => {
    try {
      const messages = (await buildExtractMessage(
        message.content as string
      )) as IMessageBody[];
      const { content } = await this.context.chat({ messages, temperature: 0 });
      // this.context.appendMsg(this.buildChatMessage(content));
      this.sendTaskSuccessMsg(content, message.from);
      return;
    } catch (e) {
      this.sendTaskFailedMsg(e.message, message.from);
    } finally {
      this.context.setTyping(false);
    }
  };
}

export default new Format();
