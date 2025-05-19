import { ChatPluginBase, IChatPlugin } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
import instruction from './promps/instruction.excel.md';
import React from "react";
import i18n from 'chat-list/locales/i18n';
import sallyPng from 'chat-list/assets/img/sally-32.png';
import ContextSheet from "chat-list/components/context-sheet";
import { ISheetInfo } from "chat-list/types/api/sheet";

/**
 * Main service, task split ,plan
 */
export class Main extends ChatPluginBase implements IChatPlugin {
  name = "Sally";
  icon = sallyPng;
  action = "sally";
  placeholder = i18n.t('agent:formula_placeholder', "Message Sally");
  shortDescription = "";
  description = "Your AI Formula Assistant, help you generate AI Formula.";
  instruction = instruction;
  introduce = i18n.t('agent:ai-formula_introduction', "Hi! I'm Sally,How can I assist you today?");
  fileConfig = {
    accept: {
      text: true,
      image: true
    },
    maxSize: 20 * 1014 * 1024,
    maxFiles: 5,
    multiple: true,
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  renderMessageContext = (context: string) => {
    const sheetInfo: ISheetInfo = JSON.parse(context);
    return (
      <ContextSheet address={sheetInfo.activeRange} />
    );
  };
}
export default new Main();
