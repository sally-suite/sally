import { QuickReplyItem } from "chat-list/types/message";
import { ChatPluginBase, IChatPlugin } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
import { LlmModel } from "chat-list/types/chat";
import instruction from './promps/instruction.md'
import { getSheetInfo } from "chat-list/service/sheet";
import React from "react";
import i18n from 'chat-list/locales/i18n';
import sallyPng from 'chat-list/assets/img/sally-32.png';
import CardIntroduce from 'chat-list/components/card-introduce';
// import introduce from './promps/introduce.md'
// import sheetApi from '@api/sheet'
import understandPrompt from './promps/understand.excel.md'

import { chatByTemplate } from "chat-list/service/message";
import { snakeToWords } from "chat-list/utils";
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
  // introduce = introduce;
  introduce = () => {
    return <CardIntroduce />
  }
  fileConfig = {
    accept: {
      text: true,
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
    //   // ...agents,
    //   {
    //     code: 'test',
    //     name: 'test'
    //   }
    // ]

    return [];
  };
  onQuickReply = async (item: QuickReplyItem) => {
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
    // const result = await sheetApi.get();
    // console.log(result)
    // sheetApi.AddChart({
    //   type: 'Pie',
    //   title: 'aaa',
    //   xAxisTitle: 'City',
    //   yAxisTitle: 'a',
    //   yAxisTitles: ['Sales'],
    //   isStack: false,
    // })

  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  injectContext = async () => {
    return await getSheetInfo();
  }
  tools = ['generate_function', 'recommend_charts', 'generate_table', 'generate_pivot_table', 'complete_table', 'filter_by_condition', 'code_interpreter'];
  agents = ['intelligent', 'translate', 'vision', 'python', 'vba'];
  // onLoad = () => {
  //   // this.agents = this.context.plugins.filter(p => p.action != this.action).map(p => p.action);
  //   const { appendMsg } = this.context;
  //   appendMsg(buildChatMessage(<CardIntroduce />, 'card', 'assistant'));
  // }

  onReceive = async (message: IChatMessage) => {
    const { setTyping, plugins, appendMsg, updateMsg, agentTools, tools } = this.context;
    setTyping(true);
    if (!message.content) {
      return;
    }
    if (this.memory.length == 0 && agentTools.length > 1) {
      const sheetInfo = await getSheetInfo();
      if (sheetInfo) {
        const toolList = agentTools.map((item) => {
          const tool = tools.find(p => p.name == item.id);
          return { name: snakeToWords(tool.name), description: tool.description }
        })
        this.push({ role: 'user', content: message.content })
        const newMsg = this.buildChatMessage('', 'text', message.to, 'assistant');
        let isAppend = false;
        const result = await chatByTemplate(understandPrompt, {
          input: message.content,
          sheet_info: sheetInfo,
          tool_list: JSON.stringify(toolList, null, 2),
          language: (message.content as string).substring(0, 2)
        },
          { stream: true },
          (done, result) => {
            if (!result.content) {
              return;
            }
            if (!isAppend) {
              isAppend = true;
              newMsg.content = result.content;
              appendMsg(newMsg)
            } else {
              newMsg.content = result.content;
              updateMsg(newMsg._id, newMsg);
            }
          }
        )
        this.push({ role: 'assistant', content: result.content })
        return;
      }
    }
    return await super.onReceive(message)
  }
}
export default new Main();
