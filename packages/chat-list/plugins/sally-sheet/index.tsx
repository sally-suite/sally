import { QuickReplyItem } from "chat-list/types/message";
import { ChatPluginBase, IChatPlugin } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
import { IMessageBody, LlmModel } from "chat-list/types/chat";
import instruction from './promps/instruction.md'
import { buildChatMessage, snakeToWords } from "chat-list/utils";
import { getSheetInfo } from "chat-list/service/sheet";
import CardFormulaInfo from "chat-list/components/card-sheet-info";
import React from "react";
import i18n from 'chat-list/locales/i18n';
import sallyPng from 'chat-list/assets/img/sally-32.png';
import CardIntroduce from 'chat-list/components/card-introduce'
import understandPrompt from './promps/understand.md'
import { chatByTemplate } from "chat-list/service/message";
// import introduce from './promps/introduce.md'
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
  // introduce = i18n.t('prompt:sheet_introduction', "Hi! I'm Sally,How can I assist you today?");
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
    //     name: capitalizeFirstLetter(i18n.t(`sheet.agent.${agent.id}` as any)),
    //     tip: i18n.t(`sheet.agent.${agent.id}.short_escription`, '')
    //   }
    // });

    // return [
    //   // {
    //   //   code: 'setting',
    //   //   name: i18n.t('sheet.menu.data_context', 'Data Context'),
    //   //   tip: i18n.t('sheet.menu.data_context_tip', 'Show the data context of the current chat')
    //   // },
    //   ...agents
    // ]
    return [];
  };
  onQuickReply = (item: QuickReplyItem) => {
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
      setPlugin(plg);
    }
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  conversationMemory: IMessageBody[] = [];
  currentTask: { name: string, requirement: string };
  step = 0;

  confirmSheetInfo = async (): Promise<string> => {
    return new Promise((resolve) => {
      this.context.appendMsg(this.buildChatMessage(
        <CardFormulaInfo onSubmit={(content) => {
          resolve(content);
        }} />, 'card'))
    })
  }
  injectContext = async () => {
    const sheetInfo = await getSheetInfo();
    return `${sheetInfo}`
  }
  tools = ['generate_function', 'recommend_charts', 'generate_table', 'generate_pivot_table', 'complete_table', 'code_interpreter'];
  agents = ['intelligent', 'translate', 'analyst', 'vision', 'coder', 'python'];
  onLoad = () => {
    // this.agents = this.context.plugins.filter(p => p.action != this.action).map(p => p.action);
  }
  // handleToolCall = async (message: IChatMessage, response: IChatResult, toolMap: any, dataContext: string) => {
  //   const { tool_calls } = response;
  //   this.push({ role: 'assistant', content: response.content, tool_calls: tool_calls })
  //   for (let i = 0; i < tool_calls.length; i++) {
  //     const tool_call = tool_calls[i];
  //     const name = tool_call.function.name;
  //     try {
  //       let res;
  //       if (typeof toolMap[name] === 'function') {
  //         res = await this.handleTools(tool_call, toolMap, dataContext)
  //       }
  //       if (typeof toolMap[name] === 'object') {
  //         res = await this.handleAgents(message, tool_call, toolMap)
  //       }

  //       if (typeof res === 'string') {

  //         this.push({
  //           "tool_call_id": tool_call.id,
  //           "role": "tool",
  //           "name": name,
  //           "content": res,
  //         })
  //       } else if (typeof res == 'object' && typeof res.type === 'string') {
  //         this.push({
  //           "tool_call_id": tool_call.id,
  //           "role": "tool",
  //           "name": name,
  //           "content": res.content
  //         })
  //       } else {
  //         this.push({
  //           "tool_call_id": tool_call.id,
  //           "role": "tool",
  //           "name": name,
  //           "content": JSON.stringify(res),
  //         })
  //       }

  //     } catch (e) {
  //       this.push({
  //         "tool_call_id": tool_call.id,
  //         "role": "tool",
  //         "name": name,
  //         "content": 'Task execution failure',
  //       })
  //     }

  //   }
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
