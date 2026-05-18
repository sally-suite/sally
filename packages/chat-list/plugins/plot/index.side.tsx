import { ChatPluginBase, IChatPlugin } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
import introduce from './promps/introduce.md';
import React from "react";
import instruction from './promps/instruction.md';
import PythonRender from 'chat-list/components/render-python';
// import { tools } from 'chat-list/tools/sheet/coder';
import { getSheetInfo } from "chat-list/service/sheet";
import description from './promps/description.md';
import i18n from 'chat-list/locales/i18n';
import { initEnv } from "chat-list/tools/sheet/python/util";
import avatarPng from 'chat-list/assets/img/python-32.png';

/**
 * Code generation and run it in Google Apps Script
 */
export class Code extends ChatPluginBase implements IChatPlugin {
  name = i18n.t('doc.agent.plot', 'Research Plots');
  icon = avatarPng;
  // model = null;
  action = "plot";
  placeholder = i18n.t('sheet.agent.sally.placeholder', "Chat with me Or @ agent to help you.");
  shortDescription = i18n.t('doc.agent.plot.short_description', "Generate python code and run it to edit data or generate charts.");
  description = description;
  instruction = instruction;
  introduce = introduce;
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
  //   return [{
  //     code: 'editor',
  //     name: 'Editor'
  //   }] as QuickReplyItem[];
  // };
  // onQuickReply = (quickReply: QuickReplyItem) => {
  //   // const context = this.context;
  //   // if (quickReply.code == 'editor') {
  //   //   context.setMode('custom');
  //   // }
  // }
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  tools = ['pip_install', 'python_interpreter', 'create_slide'];
  agents = ['analyst'];
  render = () => {
    return (
      <PythonRender />
    );
  };
}

export default new Code();
