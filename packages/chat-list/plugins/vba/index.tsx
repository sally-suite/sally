import { QuickReplyItem } from "chat-list/types/message";
import { ChatPluginBase, IChatPlugin } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
import { Code2 } from "lucide-react";
import introduce from './promps/introduce.md'
import React from "react";
import instruction from './promps/instruction.md';
import VbaRender from 'chat-list/components/render-vba';
// import { tools } from 'chat-list/tools/sheet/coder';
import { getSheetInfo } from "chat-list/service/sheet";
import description from './promps/description.md';
import i18n from 'chat-list/locales/i18n';
import vbaPng from 'chat-list/assets/img/vba-32.png'
/**
 * Code generation and run it in Google Apps Script
 */
export class Code extends ChatPluginBase implements IChatPlugin {
  name = i18n.t('sheet.agent.vba', "VBA");
  icon = vbaPng;
  // model = null;
  action = "vba";
  placeholder = "Input your vba code generation request";
  shortDescription = i18n.t('sheet.agent.vba.short_escription', "Generate VBA code for you.");
  description = description;
  instruction = instruction;
  introduce = introduce;
  quickReplies = (input: string) => {
    return [] as QuickReplyItem[];
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  tools: any = [];
  injectContext = async () => {
    return await getSheetInfo()
  }
  render = () => {
    return <VbaRender />
  }
}

export default new Code();
