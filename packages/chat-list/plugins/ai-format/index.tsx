import { QuickReplyItem } from 'chat-list/types/message';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import introduce from './prompts/introduce.md';
import instruction from './prompts/instruction.md';
import description from './prompts/description.md';

import React from 'react';
import i18n from 'chat-list/locales/i18n';
import imagePng from 'chat-list/assets/img/format-32.png';
import AIFormat from 'chat-list/components/ai-format';

export class AIFormatPlugin extends ChatPluginBase implements IChatPlugin {
  name = "AI Format";
  icon = imagePng;
  fileConfig = {
    accept: {
      image: true
    },
    maxSize: 20 * 1014 * 1024,
    maxFiles: 5,
    multiple: false,
  };
  mode = 'custom';
  action = 'ai-format';
  // mode?: ModeType = 'custom'
  shortDescription = i18n.t('sheet.agent.vision.short_description', "Extract information from images.");
  description = description;
  instruction = instruction;
  placeholder = 'Upload an image and tell me your requirements.';
  introduce = introduce;
  quickReplies = (input: string) => {
    return [];
  };
  onQuickReply = async (item: QuickReplyItem): Promise<any> => {
    return [];
  };
  onSend = (input: IChatMessage) => {
    return input;
  };
  render() {
    return <AIFormat />;
  }
}

export default new AIFormatPlugin();
