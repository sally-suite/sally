import React from 'react';
import { QuickReplyItemProps } from '@chatui/core';
import { IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import prompt from './prompts/prompt.md';
import CardTranslate from 'chat-list/components/card-translate';
import CardTranslateSet from 'chat-list/components/card-translate/setting';

import { ChatState } from 'chat-list/store/chatContext';
import { getSourceLanguage, getTargetLanguage, getTranslateEngine, setTargetLanguage } from 'chat-list/local/local';
import { buildChatMessage } from 'chat-list/utils/chat';
import sheetApi from '@api/sheet';
import { buildTranslateFunctionMessage, buildTranslateMessages } from './translate-messages';
import introduce from './prompts/introduce.md';
import { LANGUAGE_MAP } from 'chat-list/data/translate/languages';
import { translateSheetByGoogle, translateSheetByGpt } from 'chat-list/service/translate';
import { ILangItem } from 'chat-list/types/translate';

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
  description = "Help users translate sheets or user input";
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
      this.context.appendMsg(buildChatMessage(<CardTranslate />, 'card', 'assistant'));
    }
    if (item.name === 'Setting') {
      this.context.appendMsg(buildChatMessage(<CardTranslateSet
        title="Setting"
        onChange={() => {
          this.context.appendMsg(buildChatMessage('Set successfully!'));
        }}
      />, 'card', 'assistant'));
    }
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return;
  };
  onReceive = async ({ content }: any) => {
    // let lng;
    // if (languageName) {
    //   lng = LANGUAGE_MAP.find((p) => p.text === languageName);
    // } else if (languageCode) {
    //   lng = LANGUAGE_MAP.find((p) => p.value === languageCode);
    // }

    // const target = lng
    //   ? {
    //     value: lng.val,
    //     text: lng.text,
    //   }
    //   : getLocalStore(SHEET_CHAT_TO_LANG) || {
    //     value: '',
    //   };

    // const source = getLocalStore(SHEET_CHAT_FROM_LANG) || { value: '' };

    // if (!target?.value) {
    //   // const engine = getLocalStore(SHEET_CHAT_TRANSLATE_ENGINE);

    //   this.context.appendMsg(
    //     buildChatMessage('Please set your target language')
    //   );
    //   this.context.appendMsg(
    //     buildChatMessage(
    //       <CardTranslateSet
    //         title="Language setting"
    //         onChange={async ({ source, target }) => {
    //           const result = await this.translateText(content, source, target);

    //           this.context.appendMsg(buildChatMessage(result));
    //         }}
    //       />,
    //       'card'
    //     )
    //   );
    //   return;
    // }

    // build function call message, if function call return null, translate input content
    const res = await this.checkInput(content);
    if (res.function_call) {
      const name = res.function_call.name;
      const args = JSON.parse(res.function_call.arguments);
      const engine = getTranslateEngine();
      let lng: ILangItem;
      if (args.target) {
        lng = LANGUAGE_MAP.find((p) => p.value === args.target);
      }
      if (!lng) {
        lng = LANGUAGE_MAP.find((p) => p.text === args.target);
      }
      if (lng) {
        setTargetLanguage(lng)
      }
      if (name === 'translateSheet') {
        if (this.context.platform == 'google' && (!engine || engine === 'google')) {
          await translateSheetByGoogle('', lng.value);
        } else {
          await translateSheetByGpt('', lng.text);
        }
        this.context.appendMsg(buildChatMessage(<CardTranslate />, 'card', 'assistant'));
      } else if (name == 'translateText') {
        const result = await this.translateText(content, null, lng);
        this.context.appendMsg(buildChatMessage(result));
      }
    } else {
      const source = getSourceLanguage();
      const target = getTargetLanguage();
      const result = await this.translateText(content, source, target);
      this.context.appendMsg(buildChatMessage(result));
    }

    return;
  };
  async checkInput(input: string) {
    const { messages, functions } = await buildTranslateFunctionMessage(
      input
    );
    const result = await this.context.chat({
      messages,
      temperature: 0,
      functions,
    });
    const { function_call, content } = result;
    return {
      content,
      function_call
    }
  };
  async translateText(content: string, from: ILangItem, to: ILangItem) {
    const engine = getTranslateEngine();
    if (
      this.context.platform === 'google' &&
      (!engine || engine === 'google')
    ) {
      return this.translateTextByGoogle(content, from, to);
    }
    return this.translateTextByGpt(content, from, to);
  }
  async translateTextByGoogle(content: string, from: ILangItem, to: ILangItem) {
    const res = await sheetApi.translateText(content, from?.value, to?.value);
    return res;
  }
  async translateTextByGpt(content: string, from: ILangItem, to: ILangItem) {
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
