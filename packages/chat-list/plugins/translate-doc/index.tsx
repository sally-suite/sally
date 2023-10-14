import React from 'react';
import { QuickReplyItemProps } from '@chatui/core';
import { IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import prompt from './prompts/prompt.md';
import CardTranslate from 'chat-list/components/card-translate-doc';
import CardTranslateSet from 'chat-list/components/card-translate-doc/setting';

import { ChatState } from 'chat-list/store/chatContext';
import { getLocalStore } from 'chat-list/local/local';
import { buildChatMessage } from 'chat-list/utils/chat';
import sheetApi from '@api/sheet';
import { toast } from '@chatui/core';
import {
  SHEET_CHAT_FROM_LANG,
  SHEET_CHAT_TO_LANG,
  SHEET_CHAT_TRANSLATE_ENGINE,
} from 'chat-list/config/translate';
import { buildTranslateMessages } from './translate-messages';
import introduce from './prompts/introduce.md';

export class TranslateSheet implements IChatPlugin {
  context: ChatState;
  name = 'translate-doc';
  icon = 'translate';
  model = async () => {
    return {
      temperature: 0,
      prompt: prompt,
    };
  };
  action = '/translate';
  placeholder = 'Translate your input';
  description = 'Help users translate document or user input';
  introduce = introduce;
  quickReplies = (input: string) => {
    return [
      {
        action: '/translate',
        code: '/translate',
        name: 'Translate',
        icon: 'translate',
      },
      {
        action: '/translate',
        code: '/setting',
        name: 'Setting',
        icon: 'setting',
      },
    ] as unknown as QuickReplyItemProps[];
  };
  onQuickReply = (item: QuickReplyItemProps) => {
    if (item.code == '/translate') {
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
    }
    if (item.code === '/setting') {
      this.context.appendMsg({
        _id: Date.now(),
        type: 'card',
        content: (
          <CardTranslateSet
            title="Setting"
            onChange={() => {
              toast.show('Set successfully!', 'success');
            }}
          />
        ),
        position: 'left',
      });
    }
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return;
  };
  onReceive = async (message: IChatMessage) => {
    // 接收到GPT消息，解析消息，给回复
    // console.log(message.content);

    const target = getLocalStore(SHEET_CHAT_TO_LANG) || { value: '' };
    const source = getLocalStore(SHEET_CHAT_FROM_LANG) || { value: '' };
    // const engine = getLocalStore(SHEET_CHAT_TRANSLATE_ENGINE);

    if (!target?.value) {
      this.context.appendMsg(
        buildChatMessage('Please set your target language', 'text', 'assistant')
      );
      this.context.appendMsg(
        buildChatMessage(
          <CardTranslateSet
            title="Language setting"
            onChange={async ({ source, target }) => {
              const result = await this.translateText(
                message.content,
                source,
                target
              );

              this.context.appendMsg(
                buildChatMessage(result, 'text', 'assistant')
              );
            }}
          />,
          'card',
          'assistant'
        )
      );
      return;
    }
    const result = await this.translateText(message.content, source, target);

    this.context.appendMsg(buildChatMessage(result, 'text', 'assistant'));

    return;
  };
  async translateText(content: string, from: any, to: any) {
    const engine = getLocalStore(SHEET_CHAT_TRANSLATE_ENGINE);
    if (
      this.context.platform === 'google' &&
      (!engine || engine === 'google')
    ) {
      return this.translateTextByGoogle(content, from, to);
    }
    return this.translateTextByGpt(content, from, to);
  }
  async translateTextByGoogle(content: string, from: any, to: any) {
    const res = await sheetApi.translateText(content, from?.value, to?.value);
    return res;
  }
  async translateTextByGpt(content: string, from: any, to: any) {
    const messages = buildTranslateMessages(to?.text, content);
    const result = await this.context.chat({
      messages,
      temperature: 0,
      model: '',
    });
    return result.content;
  }
}

export default new TranslateSheet();
