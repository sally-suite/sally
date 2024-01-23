import React from 'react';
import { QuickReplyItemProps } from '@chatui/core';
import { ChatPluginBase, IChatPlugin, ITool } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import prompt from './prompts/prompt.md';
import CardTranslate from 'chat-list/components/card-translate';
import CardTranslateSet from 'chat-list/components/card-translate/setting';

import introduce from './prompts/introduce.md';
import { Languages } from 'lucide-react';
import instruction from './prompts/instruction.md';
import { tools } from 'chat-list/tools/sheet/translate';
import TanslateRender from 'chat-list/components/render-translate'
export class TranslateSheet extends ChatPluginBase implements IChatPlugin {
  name = 'Translate Sheet';
  icon = Languages;
  model = async () => {
    return {
      temperature: 0,
      prompt: prompt,
    };
  };
  action = 'translate';
  placeholder = 'Input the target language as well as the tone, the default tone is normal';
  shortDescription = "Translate your sheets.";
  description = instruction;
  introduce = introduce;
  instruction = instruction;
  quickReplies = (input: string) => {
    return [
      {
        action: '/translate',
        name: 'Translate Sheet'
      },
      {
        action: '/translate',
        name: 'Setting'
      },
    ] as unknown as QuickReplyItemProps[];
  };
  onQuickReply = (item: QuickReplyItemProps) => {
    if (item.name == 'Translate Sheet') {
      this.sendMsg(this.buildChatMessage(<CardTranslate />, 'card'));
    }
    if (item.name === 'Setting') {
      this.sendMsg(this.buildChatMessage(<CardTranslateSet
        title="Setting"
        onChange={() => {
          this.sendMsg(this.buildChatMessage('Set successfully!'));
        }}
      />, 'card'));
    }
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return;
  };
  tools: ITool[] = tools;
  render = () => {
    return <TanslateRender />;
  }
}

export default new TranslateSheet();
