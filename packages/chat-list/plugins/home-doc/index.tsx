import { QuickReplyItemProps } from '@chatui/core';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { ChatState } from 'chat-list/store/chatContext';
import { IMessageBody } from 'chat-list/types/chat';
import { buildChatMessages } from 'chat-list/service/chat';
import CardTranslate from 'chat-list/components/card-translate-doc';
import CardSummarize from 'chat-list/components/card-doc-summarize';
import CardArticleQuality from 'chat-list/components/card-doc-optimize';
import React from 'react';
import { matchTextWithWeight } from 'chat-list/utils';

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
];

export class Start extends ChatPluginBase implements IChatPlugin {
  context: ChatState;
  name = 'Chat with GPT3.5';
  icon = 'home';
  action = '/';
  placeholder = 'Input your message...';
  description = 'Chat with GPT3.5';
  introduce = `Hi! I'm Sally,How can I assist you today?`;
  quickReplies = (input: string) => {
    return (quickReplies as QuickReplyItemProps[]).filter((p) => {
      const reuslt = matchTextWithWeight(p.name, input);
      return reuslt.match;
    });
  };
  onQuickReply = (item: QuickReplyItemProps) => {
    if (item.code == 'translate') {
      this.sendMsg({
        _id: Date.now(),
        type: 'card',
        content: (
          <CardTranslate
            onTranslate={(text) => {
              this.sendMsg(
                this.buildChatMessage(text, 'text')
              );
            }}
          />
        ),
        position: 'left',
      });
    } else if (item.code == 'summarize') {
      this.sendMsg({
        _id: Date.now(),
        type: 'card',
        content: (
          <CardSummarize
            onMessage={(text) => {
              this.sendMsg(
                this.buildChatMessage(text, 'text')
              );
            }}
          />
        ),
        position: 'left',
      });
    } else if (item.code == 'optimize') {
      this.sendMsg({
        _id: Date.now(),
        type: 'card',
        content: (
          <CardArticleQuality
            onMessage={(text) => {
              this.sendMsg(
                this.buildChatMessage(text, 'text')
              );
            }}
          />
        ),
        position: 'left',
      });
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
