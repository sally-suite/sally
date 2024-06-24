import { QuickReplyItem } from 'chat-list/types/message';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { LlmModel, } from 'chat-list/types/chat';
import { capitalizeFirstLetter } from 'chat-list/utils';
import i18n from 'chat-list/locales/i18n';
import instruction from './prompt/instruction.md';
import CardIntroduce from 'chat-list/components/card-introduce'
import React from 'react';
import docApi from '@api/doc'
import sallyPng from 'chat-list/assets/img/sally-32.png';

export class Start extends ChatPluginBase implements IChatPlugin {
  name = 'Sally';
  icon = sallyPng;
  models = [LlmModel.GPT3_5_TURBO, LlmModel.GPT4, LlmModel.GEMINI_PRO]
  // model = null;
  action = "sally";
  placeholder = i18n.t('doc.agent.sally.placeholder', 'Input your message...');;
  description = "";
  // introduce = i18n.t('common.wellcome_message', `Hi! I'm Sally, How can I assist you today?`);
  introduce = () => {
    return <CardIntroduce />
  }
  instruction = instruction;
  fileConfig = {
    accept: {
      text: true,
      image: true,
      xlsx: false
    },
    maxSize: 2 * 1014 * 1024,
    maxFiles: 1,
    multiple: false,
  };
  quickReplies = () => {
    // const { colAgents = [], plugins, platform } = this.context;
    // const agents = (colAgents || []).filter(agent => {
    //   if (!agent.enable) {
    //     return false;
    //   }
    //   const plg = plugins.find(p => p.action == agent.id);
    //   if (plg) {
    //     return plg.render
    //   }
    //   return true;
    // }).map((agent) => {
    //   return {
    //     code: agent.id,
    //     name: capitalizeFirstLetter(i18n.t(`doc.agent.${agent.id}` as any)),
    //     tip: i18n.t(`doc.agent.${agent.id}.short_escription`, agent.name)
    //   }
    // });

    // const quickReplies: QuickReplyItem[] = agents;
    // return quickReplies;
    return [];
  };
  onQuickReply = async (item: QuickReplyItem) => {
    // const { plugins, setPlugin, appendMsg, setTyping } = this.context;
    // const plg = plugins.find(p => p.action == item.code);
    // if (plg) {
    //   setPlugin(plg);
    //   return;
    // }
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  tools: any[] = ['improve_writing', 'search', 'search_news', 'search_images', 'create_images', 'generate_article', 'generate_presentation'];
  agents: any[] = ['vision', 'formula'];
  injectContext = async () => {
    const text = await docApi.getSelectedText();
    if (text) {
      return `USER SELECTED TEXT:\n\n${text}`
    }
    return "NO SELECTED TEXT.";
  }
  onReceive = async (message: IChatMessage) => {
    const { setTyping, plugins } = this.context;
    // const text = message.content as string;
    // no plugin ,chat with GPT
    setTyping(true);

    if (!message.content) {
      return;
    }

    if (message.type == 'parts') {
      if (message.files.some(p => p.name.includes('png') || p.name.includes('jpg') || p.name.includes('jpeg'))) {
        const agent = plugins.find(p => p.action === 'vision');
        const msg = await agent.onReceive(message);
        return msg;
      }
    }
    return await super.onReceive(message)
  }
}

export default new Start();
