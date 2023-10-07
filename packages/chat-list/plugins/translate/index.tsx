import React from 'react';
import { QuickReplyItemProps } from '@chatui/core';
import { IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import prompt from './prompts/prompt.md';
import CardTranslate from 'chat-list/components/card-translate';
import CardTranslateSet from 'chat-list/components/card-translate/setting';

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
import { LANGUAGE_MAP } from 'chat-list/data/translate/languages';

export class TranslateSheet implements IChatPlugin {
  context: ChatState;
  name = 'translate-sheet';
  icon = 'translate';
  model = async () => {
    return {
      temperature: 0,
      prompt: prompt,
    };
  };
  action = '/translate';
  placeholder = 'Translate your input';
  description = 'Translate Sheet or your input';
  parameters = {
    type: 'object',
    properties: {
      content: {
        type: 'string',
        description: `User input message`,
      },
      languageName: {
        type: 'string',
        description: `Language name in English `,
      },
      languageCode: {
        type: 'string',
        description: `Language name abbreviation`,
      },
    },
  };
  introduce = introduce;
  quickReplies = (input: string) => {
    return [
      {
        action: '/translate',
        name: 'Translate Sheet',
        icon: 'translate',
      },
      {
        action: '/translate',
        name: 'Setting',
        icon: 'setting',
      },
    ] as unknown as QuickReplyItemProps[];
  };
  onQuickReply = (item: QuickReplyItemProps) => {
    if (item.name == 'Translate Sheet') {
      this.context.appendMsg({
        _id: Date.now(),
        type: 'card',
        content: <CardTranslate />,
        position: 'left',
      });
    }
    if (item.name === 'Setting') {
      this.context.appendMsg({
        _id: Date.now(),
        type: 'card',
        content: (
          <CardTranslateSet
            title="Setting"
            onChange={() => {
              this.context.appendMsg(buildChatMessage('Set successfully!'));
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
  onReceive = async ({ content, languageName, languageCode }: any) => {
    let lng;
    if (languageName) {
      lng = LANGUAGE_MAP.find((p) => p.text === languageName);
    } else if (languageCode) {
      lng = LANGUAGE_MAP.find((p) => p.val === languageCode);
    }

    const target = lng
      ? {
          value: lng.val,
          text: lng.text,
        }
      : getLocalStore(SHEET_CHAT_TO_LANG) || {
          value: '',
        };

    const source = getLocalStore(SHEET_CHAT_FROM_LANG) || { value: '' };

    if (!target?.value) {
      // const engine = getLocalStore(SHEET_CHAT_TRANSLATE_ENGINE);

      this.context.appendMsg(
        buildChatMessage('Please set your target language')
      );
      this.context.appendMsg(
        buildChatMessage(
          <CardTranslateSet
            title="Language setting"
            onChange={async ({ source, target }) => {
              const result = await this.translateText(content, source, target);

              this.context.appendMsg(buildChatMessage(result));
            }}
          />,
          'card'
        )
      );
      return;
    }
    const result = await this.translateText(content, source, target);

    this.context.appendMsg(buildChatMessage(result));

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
    return result?.content;
  }
}

export default new TranslateSheet();
