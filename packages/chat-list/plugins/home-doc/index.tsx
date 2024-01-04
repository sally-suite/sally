import { QuickReplyItemProps } from '@chatui/core';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { ChatState } from 'chat-list/store/chatContext';
import { IMessageBody, LlmModel } from 'chat-list/types/chat';
import { buildChatMessages } from 'chat-list/service/chat';
import CardTranslate from 'chat-list/components/card-translate-doc';
import CardSummarize from 'chat-list/components/card-doc-summarize';
import CardArticleQuality from 'chat-list/components/card-doc-optimize';
import React from 'react';
import { matchTextWithWeight } from 'chat-list/utils';
import { Book } from 'lucide-react';

const quickReplies: QuickReplyItemProps[] = [
  {
    code: 'translate',
    name: 'Translate',
    icon: 'translate',
  },
  {
    code: 'summarize',
    name: 'Summarize',
    icon: '',
  },
  {
    code: 'optimize',
    name: 'Optimize',
    icon: '',
  },
  {
    code: 'contine-write',
    name: 'Contine writing',
    icon: '',
  }, {
    code: 'make-longer',
    name: 'Make longer',
    icon: '',
  },
];

export class Start extends ChatPluginBase implements IChatPlugin {
  name = 'Chat with GPT Gemini';
  icon = "👱‍♀️";
  models = [LlmModel.GPT3_5_TURBO, LlmModel.GPT4, LlmModel.GEMINI_PRO]
  // model = null;
  action = "sally";
  placeholder = 'Input your message...';
  description = "Your AI Assistant, powered by GPT or Gemini.";
  introduce = `Hi! I'm Sally,How can I assist you today?`;
  quickReplies = (input: string) => {
    return quickReplies;
  };
  onQuickReply = (item: QuickReplyItemProps) => {
    if (item.code == 'translate') {
      this.sendMsg(this.buildChatMessage(<CardTranslate
        onTranslate={(text) => {
          this.sendMsg(
            this.buildChatMessage(text, 'text')
          );
        }}
      />, 'card'));
    } else if (item.code == 'summarize') {
      this.sendMsg(this.buildChatMessage(<CardSummarize
        onMessage={(text) => {
          this.sendMsg(
            this.buildChatMessage(text, 'text')
          );
        }}
      />, 'card'));
    } else if (item.code == 'optimize') {
      this.sendMsg(this.buildChatMessage(<CardArticleQuality
        onMessage={(text) => {
          this.sendMsg(
            this.buildChatMessage(text, 'text')
          );
        }}
      />, 'card'));
    }
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  onReceive = async (message: IChatMessage) => {
    const messages = (await buildChatMessages(
      this.context.messages,
      'user',
      message.content,
      "You are Sally, user's assistant. you can answer questions and assist user, if your answer have code or table ,you need to return markdown format."
    )) as IMessageBody[];
    const { content } = await this.context.chat({ messages, temperature: 0.7 });
    const newMsg = this.buildChatMessage(content);
    this.sendMsg(newMsg);
    return;
  };
}

export default new Start();
