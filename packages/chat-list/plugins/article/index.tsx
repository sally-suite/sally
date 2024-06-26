import { QuickReplyItem } from 'chat-list/types/message';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { LlmModel, } from 'chat-list/types/chat';
import i18n from 'chat-list/locales/i18n';
import instruction from './prompt/instruction.md';
import CardIntroduce from 'chat-list/components/card-introduce'
import React from 'react';
// import avatar from 'chat-list/assets/img/word-32.png';
import { func } from 'chat-list/tools/side/doc/generate_doc_for_download'
export class Start extends ChatPluginBase implements IChatPlugin {
  name = 'Article';
  icon = '📘';
  models = [LlmModel.GPT3_5_TURBO, LlmModel.GPT4, LlmModel.GEMINI_PRO]
  // model = null;
  action = "article";
  placeholder = i18n.t('doc.agent.sally.placeholder', 'Input your message...');;
  description = "";
  // introduce = i18n.t('common.wellcome_message', `Hi! I'm Sally, How can I assist you today?`);
  introduce = () => {
    return <CardIntroduce />
  }
  instruction = instruction;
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
    return [{
      code: 'test',
      name: 'test',
    }];
  };
  onQuickReply = async (item: QuickReplyItem) => {
    // const { plugins, setPlugin, appendMsg, setTyping } = this.context;
    // const plg = plugins.find(p => p.action == item.code);
    // if (plg) {
    //   setPlugin(plg);
    //   return;
    // }
    func({
      context: this.context
    })
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  tools: any[] = ['search', 'search_news', 'search_images', 'create_images', 'generate_article'];
  agents: any[] = [];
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
