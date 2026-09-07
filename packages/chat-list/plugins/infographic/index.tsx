import React from 'react';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage, QuickReplyItem } from 'chat-list/types/message';
import instruction from './prompts/instruction.md';
import i18n from 'chat-list/locales/i18n';
import umlPng from 'chat-list/assets/img/flow-chart.png';

/**
 * Infographic（信息图）Agent
 */
export class UML extends ChatPluginBase implements IChatPlugin {
  name = i18n.t('doc.agent.infographic', 'Infographic');
  icon = umlPng;
  action = 'uml';
  shortDescription = "";
  description = "";
  placeholder = i18n.t('agent:infographic_placeholder', "Describe your Infographic needs");
  instruction = instruction;
  introduce = i18n.t('agent:infographic_introduction', "Hi! I'm Sally,How can I assist you today?");
  quickReplies = () => {
    return [];
  };
  onQuickReply = async (item: QuickReplyItem) => {
    // 暂无快捷回复处理逻辑
  };
  onSend = (input: IChatMessage) => {
    return input;
  };
  tools: any[] = ['search', 'insert_text'];
}

export default new UML();
