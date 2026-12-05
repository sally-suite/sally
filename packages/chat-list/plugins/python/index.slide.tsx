import { ChatPluginBase, IChatPlugin } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
import instruction from './promps/instruction.md';
// import { tools } from 'chat-list/tools/sheet/coder';
import description from './promps/description.md';
import i18n from 'chat-list/locales/i18n';
import avatarPng from 'chat-list/assets/img/bar-chart.png';
import PythonRender from 'chat-list/components/render-python';
import React from "react";
import { dataRangeAnalyzeMixin } from '../_mixins/sheet';

/**
 * Code generation and run it in Google Apps Script
 */
export class Code extends ChatPluginBase implements IChatPlugin {
  name = i18n.t('sheet.agent.python', 'Python');
  icon = avatarPng;
  action = "python";
  placeholder = i18n.t('agent:excel_placeholder', "Upload Excel file and input your data analysis request");
  shortDescription = i18n.t('sheet.agent.python.short_description', "Generate python code and run it to edit data or generate charts.");
  description = description;
  instruction = instruction;
  introduce = i18n.t('agent:excel_introduction', "How can I assist you today?");
  fileConfig = {
    accept: {
      text: true,
      xlsx: true
    },
    maxSize: 20 * 1014 * 1024,
    maxFiles: 5,
    multiple: true,
  };
  // quickReplies = () => {
  //   // return [{
  //   //   code: 'editor',
  //   //   name: 'Editor'
  //   // }] as QuickReplyItem[];
  //   return [];
  // };
  // onQuickReply = (quickReply: QuickReplyItem) => {
  //   const context = this.context;
  //   if (quickReply.code == 'editor') {
  //     context.setMode(this.action, 'custom');
  //   }
  // }
  tools = ['python_interpreter', 'create_slide'];
  onReceive = async (message: IChatMessage) => {
    const { setTyping } = this.context;
    setTyping(true);
    if (!message.content) {
      return;
    }
    
    return await super.onReceive(message);
  };
  render = () => {
    return (
      <PythonRender />
    );
  };
}

export default new Code(dataRangeAnalyzeMixin);
