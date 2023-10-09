import { QuickReplyItemProps } from '@chatui/core';
import { IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { ChatState } from 'chat-list/store/chatContext';
import { IMessageBody } from 'chat-list/types/chat';
import { buildChatMessage } from 'chat-list/utils/chat';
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

export class Start implements IChatPlugin {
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
      this.context.appendMsg({
        _id: Date.now(),
        type: 'card',
        content: (
          <CardTranslate
            onTranslate={(text) => {
              this.context.appendMsg(
                buildChatMessage(text, 'text', 'assistant')
              );
            }}
          />
        ),
        position: 'left',
      });
    } else if (item.code == 'summarize') {
      this.context.appendMsg({
        _id: Date.now(),
        type: 'card',
        content: (
          <CardSummarize
            onMessage={(text) => {
              this.context.appendMsg(
                buildChatMessage(text, 'text', 'assistant')
              );
            }}
          />
        ),
        position: 'left',
      });
    } else if (item.code == 'optimize') {
      this.context.appendMsg({
        _id: Date.now(),
        type: 'card',
        content: (
          <CardArticleQuality
            onMessage={(text) => {
              this.context.appendMsg(
                buildChatMessage(text, 'text', 'assistant')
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
    const newMsg = buildChatMessage(content);
    this.context.appendMsg(newMsg);
    return;
  };
  summarize = () => {};
}

export default new Start();
