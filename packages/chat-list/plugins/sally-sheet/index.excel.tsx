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
import sallyPng from 'chat-list/assets/img/sally-32.png';
import CardIntroduce from 'chat-list/components/card-introduce'
// import sheetApi from '@api/sheet'
/**
 * Main service, task split ,plan
 */
export class Main extends ChatPluginBase implements IChatPlugin {
  name = "Sally";
  icon = sallyPng;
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
  introduce = () => {
    return <CardIntroduce />
  }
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
    // const { colAgents = [], plugins } = this.context;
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
    //     name: capitalizeFirstLetter(i18n.t(`sheet.agent.${agent.id}` as any, agent.name)),
    //     tip: i18n.t(`sheet.agent.${agent.id}.short_escription`, agent.name)
    //   }
    // });

    // return [
    //   ...agents,
    //   // {
    //   //   code: 'test',
    //   //   name: 'test'
    //   // }
    // ]

    // const { agentTools = [], setAgentTool } = this.context;
    // const agents = (agentTools || []).filter(tool => {
    //   if (!tool.enable) {
    //     return false;
    //   }
    //   const plg = this.tools.find(p => p == tool.id);
    //   if (plg) {
    //     return true;
    //   }
    //   return false;
    // }).map((tool) => {
    //   return {
    //     code: tool.id,
    //     name: capitalizeFirstLetter(i18n.t(`tool:${tool.id}` as any, tool.name)),
    //     onRemove: (id: string) => {
    //       setAgentTool(id, false)
    //     }
    //   }
    // });

    // return [
    //   ...agents,
    //   // {
    //   //   code: 'test',
    //   //   name: 'test'
    //   // }
    // ]

    return [];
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
    // const { appendMsg, setDataContext, plugins, setPlugin, setMode } = this.context;
    // if (item.code === 'setting') {
    //   appendMsg?.(this.buildChatMessage(
    //     <CardFormulaInfo
    //       onSubmit={(content: string) => {
    //         console.log(content);
    //         setDataContext(content);
    //         appendMsg(buildChatMessage(content, 'text', 'user'));
    //       }}
    //     />, 'card'));
    // } else {
    //   const plg = plugins.find(p => p.action == item.code);
    //   setMode('custom');
    //   setPlugin(plg)
    // }
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  injectContext = async () => {
    return await getSheetInfo();
  }
  tools = ['generate_function', 'recommend_charts', 'generate_table', 'generate_pivot_table', 'complete_table', 'filter_by_condition', 'edit_data'];
  agents = ['intelligent', 'translate', 'vision', 'python', 'vba'];
  // onLoad = () => {
  //   // this.agents = this.context.plugins.filter(p => p.action != this.action).map(p => p.action);
  //   const { appendMsg } = this.context;
  //   appendMsg(buildChatMessage(<CardIntroduce />, 'card', 'assistant'));
  // }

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
