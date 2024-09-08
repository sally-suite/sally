import { QuickReplyItem } from "chat-list/types/message";
import { ChatPluginBase, IChatPlugin } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
import { Code2 } from "lucide-react";
import introduce from './promps/introduce.md'
import React from "react";
import instruction from './promps/instruction.md';
import CoderRender from 'chat-list/components/render-coder';
// import { tools } from 'chat-list/tools/sheet/coder';
import { getSheetInfo } from "chat-list/service/sheet";
import description from './promps/description.md';
import i18n from 'chat-list/locales/i18n';
import GSPng from 'chat-list/assets/img/gs-32.png'
import { dataRangeAnalyzeMixin } from '../_mixins/sheet';

/**
 * Code generation and run it in Google Apps Script
 */
export class Code extends ChatPluginBase implements IChatPlugin {
  name = i18n.t('sheet.agent.coder', 'Coder')
  icon = GSPng;
  // model = null;
  action = "coder";
  placeholder = i18n.t('agent:coder_placeholder', "Enter your sheet editing requirements");
  shortDescription = i18n.t('sheet.agent.coder.short_description', "Code generation and run it in Google Apps Script.");
  description = description;
  instruction = instruction;
  introduce = i18n.t('agent:coder_introduction', "Hi!How can I assist you today?");
  quickReplies = (input: string) => {
    return [{
      code: 'editor',
      name: 'Editor'
    }] as QuickReplyItem[];
  };
  onQuickReply = (quickReply: QuickReplyItem) => {
    const context = this.context;
    if (quickReply.code == 'editor') {
      context.setMode('custom');
    }
  }
  tools = ['code_interpreter'];
  injectContext = async () => {
    return await getSheetInfo()
  }
  // onReceive = async (message: IChatMessage): Promise<IChatMessage> => {
  //   const { content = '' } = await this.chat(message.content, systemPrompt);
  //   const code = extractCodeFromMd(content);
  //   return new Promise((resole, reject) => {
  //     if (code) {
  //       const msg = this.buildChatMessage(
  //         <CardScript script={code}
  //           onComplete={() => {
  //             resole(this.buildChatMessage('Task complete.', 'text'))
  //           }}
  //           onError={(e) => {
  //             reject(e)
  //           }}
  //         />, 'card', message?.from?.name, 'assistant', content)
  //       this.context.appendMsg(msg);
  //     } else {
  //       resole(this.buildChatMessage(content, 'text', message?.from?.name, 'assistant'))
  //     }
  //   })
  // };
  analyzeDataRange: (content: string) => Promise<void>;
  showSheetInfo: (message: IChatMessage) => void;
  onReceive = async (message: IChatMessage) => {
    const { setTyping } = this.context;
    if (!message.content) {
      return;
    }
    setTyping(true);
    if (this.memory.length == 0) {
      await this.analyzeDataRange(message.content);
      setTyping(true);
      await this.showSheetInfo(message);
      return;
    }
    return await super.onReceive(message)
  }
  render = () => {
    return (
      <CoderRender />
    )
  }
}

export default new Code(dataRangeAnalyzeMixin);
