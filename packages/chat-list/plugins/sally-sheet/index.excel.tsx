import { QuickReplyItem } from "chat-list/types/message";
import { ChatPluginBase, IChatPlugin } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
import { IMessageBody, LlmModel } from "chat-list/types/chat";
import instruction from './promps/instruction.md'
import { buildChatMessage, capitalizeFirstLetter } from "chat-list/utils";
import { getSheetInfo } from "chat-list/service/sheet";
import CardFormulaInfo from "chat-list/components/card-sheet-info";
import React from "react";
import i18n from 'chat-list/locales/i18n';
import SallyAvatar from 'chat-list/components/avatars/sally'
// import sheetApi from '@api/sheet'
/**
 * Main service, task split ,plan
 */
export class Main extends ChatPluginBase implements IChatPlugin {
  name = "Sally";
  icon = SallyAvatar;
  models = [LlmModel.GPT3_5_TURBO, LlmModel.GPT4, LlmModel.GEMINI_PRO]
  model = {
    prompt: ``,
    temperature: 0.7
  }
  action = "sally";
  placeholder = i18n.t('sheet.agent.sally.placeholder', "Chat with me Or @ agent to help you.");
  shortDescription = "";
  description = "Your AI Assistant, help you edit sheet, powered by GPT or Gemini.";
  instruction = instruction;
  introduce = i18n.t('prompt:introduction_excel', "Hi! I'm Sally,How can I assist you today?");
  fileConfig = {
    accept: {
      text: false,
      image: true
    },
    maxSize: 2 * 1014 * 1024,
    maxFiles: 3,
    multiple: true,
  };
  quickReplies = () => {
    const { colAgents = [], plugins } = this.context;
    const agents = (colAgents || []).filter(agent => {
      if (!agent.enable) {
        return false;
      }
      const plg = plugins.find(p => p.action == agent.id);
      if (plg) {
        return plg.render
      }
      return true;
    }).map((agent) => {
      return {
        code: agent.id,
        name: capitalizeFirstLetter(i18n.t(`sheet.agent.${agent.id}` as any, agent.name)),
        tip: i18n.t(`sheet.agent.${agent.id}.short_escription`, agent.name)
      }
    });

    return [
      ...agents,
      // {
      //   code: 'test',
      //   name: 'test'
      // }
    ]
  };
  onQuickReply = (item: QuickReplyItem) => {
    // if (item.code === 'test') {
    //   sheetApi.createPivotTable({
    //     title: 'Sales',
    //     rows: ['City'],
    //     columns: [],
    //     values: [{
    //       title: 'Sales',
    //       summarize_by: 'SUM',
    //       show_as: 'DEFAULT'
    //     }, {
    //       title: 'Orders',
    //       summarize_by: 'SUM',
    //       show_as: 'PERCENT_OF_GRAND_TOTAL'
    //     }, {
    //       title: 'Revenue',
    //       summarize_by: 'SUM',
    //       show_as: 'PERCENT_OF_GRAND_TOTAL'
    //     }],
    //     filters: [],
    //     source_range: "E9:H28"
    //   })
    //   return;
    // }
    const { appendMsg, setDataContext, plugins, setPlugin, setMode } = this.context;
    if (item.code === 'setting') {
      appendMsg?.(this.buildChatMessage(
        <CardFormulaInfo
          onSubmit={(content: string) => {
            console.log(content);
            setDataContext(content);
            appendMsg(buildChatMessage(content, 'text', 'user'));
          }}
        />, 'card'));
    } else {
      const plg = plugins.find(p => p.action == item.code);
      setMode('custom');
      setPlugin(plg)
    }
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  injectContext = async () => {
    return await getSheetInfo();
  }
  tools = ['write_function', 'recommend_charts', 'create_by_name', 'create_pivot_table', 'chat_with_selected_data', 'python_interpreter'];
  agents = ['function', 'chart', 'filter', 'intelligent', 'translate', 'analyst', 'vision', 'knowledge', 'python', 'vba'];
  onLoad = () => {
    // this.agents = this.context.plugins.filter(p => p.action != this.action).map(p => p.action);
  }

  onReceive = async (message: IChatMessage) => {
    const { setTyping, plugins } = this.context;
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
export default new Main();
