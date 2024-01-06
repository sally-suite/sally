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
import promptSetting from './prompt'
import { chatWithPrompt } from 'chat-list/service/doc';
import docApi from '@api/doc'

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
    code: 'contine_write',
    name: 'Contine writing',
    icon: '',
  },
  {
    code: 'make_longer',
    name: 'Make longer',
    icon: '',
  },
  {
    code: 'make_shorter',
    name: 'Make shorter',
    icon: '',
  },
  {
    code: 'make_titles',
    name: 'Make titles',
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
  fileConfig = {
    accept: {
      text: true
    },
    maxSize: 2 * 1014 * 1024,
    maxFiles: 1,
    multiple: false,
  };
  quickReplies = (input: string) => {
    return quickReplies;
  };
  onQuickReply = async (item: QuickReplyItemProps) => {
    if (item.code == 'translate') {
      this.sendMsg(this.buildChatMessage(<CardTranslate
        onTranslate={(text) => {
          this.sendMsg(
            this.buildChatMessage(text, 'text')
          );
        }}
      />, 'card'));
    } else {
      this.context.setTyping(true)
      const prompt = promptSetting[item.code];
      const text = await docApi.getSelectedText();
      const result = await this.context.chat({
        messages: [
          {
            role: 'system',
            content: prompt
          },
          {
            role: 'user',
            content: text,
          }]
      });
      this.sendMsg(this.buildChatMessage(result.content, 'text'));
    }
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  onReceive = async (message: IChatMessage) => {
    if (!message.text) {
      return;
    }
    const messages = (await buildChatMessages(
      this.context.messages,
      'user',
      message.content,
      "You are Sally, user's assistant. you can answer questions and assist user, if your answer have code or table ,you need to return markdown format."
    )) as IMessageBody[];
    const { content } = await this.context.chat({ messages, stream: true, temperature: 0.7 }, (done: boolean, text: string, stop) => {
      console.log(done, text)
    });
    // const newMsg = this.buildChatMessage(content);
    // this.sendMsg(newMsg);
    return;
  };
}

export default new Start();
