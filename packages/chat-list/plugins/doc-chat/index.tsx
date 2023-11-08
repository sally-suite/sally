import { QuickReplyItemProps } from '@chatui/core';
import { ChatPluginBase, IChatPlugin, IModelConfig } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import prompt from './prompt.md';
import { template } from 'chat-list/utils';
import docApi from '@api/doc';
import { ChatState } from 'chat-list/store/chatContext';
import { getSheetDataInMarkdown } from 'chat-list/service/sheet';
import { buildChatMessages } from 'chat-list/service/chat';
import { MessagesSquare } from 'lucide-react';
import React from 'react';
export class SheetChat extends ChatPluginBase implements IChatPlugin {
  context: ChatState;
  name = 'chat-with-doc';
  icon = MessagesSquare;
  modelCache: any = null;
  model = async (): Promise<IModelConfig> => {
    if (this.modelCache) {
      return this.modelCache;
    }
    const doc = await docApi.getDocumentContent();
    const msg = template(prompt, {
      doc,
    });
    this.modelCache = {
      temperature: 0.7,
      prompt: msg,
    } as IModelConfig;
    return this.modelCache;
  };
  action = 'chatdoc';
  description = "Answer user questions based on document content.";
  placeholder = 'Input your question';
  introduce =
    'Hi! You can chat with this document, Do you have any questions?';
  quickReplies = (input: string) => {
    // return searchTemplate(input) as QuickReplyItemProps[];
    return [] as QuickReplyItemProps[];
  };
  onQuickReply = (item: QuickReplyItemProps) => {
    return;
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  onReceive = async (message: IChatMessage) => {
    // 接收到GPT消息，解析消息，给回复
    try {
      const messages = await buildChatMessages(
        this.context.messages,
        'user',
        message.content as string,
        (await this.model()).prompt
      );
      const { content } = await this.context.chat({ messages, temperature: 0 });
      const newMsg = this.buildChatMessage(content);
      this.sendMsg(newMsg);
      this.sendTaskSuccessMsg('', message.from);
      this.context.setTyping(false)
      return message;
    } catch (e) {
      this.sendTaskFailedMsg(e.message, message.from)
    }
  };
}

export default new SheetChat();
