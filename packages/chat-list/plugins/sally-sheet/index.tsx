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
// import introduce from './promps/introduce.md'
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
  introduce = i18n.t('prompt:introduction', "Hi! I'm Sally,How can I assist you today?");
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
        name: capitalizeFirstLetter(i18n.t(`sheet.agent.${agent.id}` as any)),
        tip: i18n.t(`sheet.agent.${agent.id}.short_escription`, '')
      }
    });

    return [
      // {
      //   code: 'setting',
      //   name: i18n.t('sheet.menu.data_context', 'Data Context'),
      //   tip: i18n.t('sheet.menu.data_context_tip', 'Show the data context of the current chat')
      // },
      ...agents
    ]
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
    // else if (item.code === 'coder') {
    //   const plg = plugins.find(p => p.action == 'coder');
    //   setPlugin(plg)
    // } else if (item.code === 'function') {
    //   const plg = plugins.find(p => p.action == 'function');
    //   setPlugin(plg)
    // } else if (item.code === 'vision') {
    //   const plg = plugins.find(p => p.action == 'vision');
    //   setPlugin(plg)
    // } else if (item.code === 'translate') {
    //   const plg = plugins.find(p => p.action == 'translate');
    //   setPlugin(plg)
    // } else if (item.code === 'chart') {
    //   const plg = plugins.find(p => p.action == 'chart');
    //   setPlugin(plg)
    // } else if (item.code === 'knowledge') {
    //   const plg = plugins.find(p => p.action == 'knowledge');
    //   setPlugin(plg)
    // }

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
    return await getSheetInfo();
  }
  tools = ['write_function', 'recommend_charts', 'create_by_name', 'create_pivot_table', 'chat_with_selected_data', 'code_interpreter'];
  agents = ['function', 'chart', 'filter', 'intelligent', 'translate', 'analyst', 'vision', 'coder', 'python'];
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
