import { QuickReplyItem } from "chat-list/types/message";
import { ChatPluginBase, IChatPlugin } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
import { IChatResult, IMessageBody, LlmModel, ToolFunctinCall } from "chat-list/types/chat";
import introduce from './promps/introduce.md'
import instruction from './promps/instruction.md'
// import { tools, toolMap } from 'chat-list/tools/sheet'
import { buildChatMessage, capitalizeFirstLetter, extractMentions, removeMentions } from "chat-list/utils";
import { getSheetInfo } from "chat-list/service/sheet";
import CardFormulaInfo from "chat-list/components/card-sheet-info";
import React from "react";
import i18n from 'chat-list/locales/i18n';

/**
 * Main service, task split ,plan
 */
export class Main extends ChatPluginBase implements IChatPlugin {
  name = "Chat with GPT";
  icon = "👱‍♀️";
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
  introduce = introduce;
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
      }
    });

    return [
      {
        code: 'setting',
        name: i18n.t('sheet.menu.data_context', 'Data Context')
      },
      ...agents
    ]
  };
  onQuickReply = (item: QuickReplyItem) => {
    const { appendMsg, setDataContext, plugins, setPlugin } = this.context;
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
      setPlugin(plg)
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
    return new Promise((resolve, reject) => {
      this.context.appendMsg(this.buildChatMessage(
        <CardFormulaInfo onSubmit={(content) => {
          resolve(content);
        }} />, 'card'))
    })
  }
  injectContext = async () => {
    return await getSheetInfo();
  }
  tools = ['create_by_name', 'calculate_by_condtion', 'filter_by_condition'];
  agents = ['function', 'chart', 'intelligent', 'translate', 'analyst', 'vision', 'knowledge', 'coder'];
  onLoad = () => {
    // this.agents = this.context.plugins.filter(p => p.action != this.action).map(p => p.action);
  }
  handleToolCall = async (message: IChatMessage, response: IChatResult, toolMap: any, dataContext: string) => {
    const { tool_calls } = response;
    this.memory.push({ role: 'assistant', content: response.content, tool_calls: tool_calls })
    for (let i = 0; i < tool_calls.length; i++) {
      const tool_call = tool_calls[i];
      const name = tool_call.function.name;
      try {
        let res;
        if (typeof toolMap[name] === 'function') {
          res = await this.handleTools(tool_call, toolMap, dataContext)
        }
        if (typeof toolMap[name] === 'object') {
          res = await this.handleAgents(message, tool_call, toolMap)
        }

        if (typeof res === 'string') {

          this.memory.push({
            "tool_call_id": tool_call.id,
            "role": "tool",
            "name": name,
            "content": res,
          })
        } else if (typeof res == 'object' && typeof res.type === 'string') {
          this.memory.push({
            "tool_call_id": tool_call.id,
            "role": "tool",
            "name": name,
            "content": res.content
          })
        } else {
          this.memory.push({
            "tool_call_id": tool_call.id,
            "role": "tool",
            "name": name,
            "content": JSON.stringify(res),
          })
        }

      } catch (e) {
        this.memory.push({
          "tool_call_id": tool_call.id,
          "role": "tool",
          "name": name,
          "content": 'Task execution failure',
        })
      }

    }
  }
  onReceive = async (message: IChatMessage) => {
    const { setTyping, plugin, plugins, chat, appendMsg, updateMsg, messages, dataAsContext } = this.context;
    setTyping(true);

    if (!message.content) {
      return;
    }

    let instruction = this.instruction;

    let dataContext = this.context.dataContext;
    if (dataContext) {
      instruction = `${this.instruction}\n\n${dataContext}`;
    } else if (this.injectContext) {
      const additionalContext = await this.injectContext();
      instruction = `${this.instruction}\n\n${additionalContext}`;
      dataContext = additionalContext;
    }
    const context: IMessageBody[] = [{
      role: 'system',
      content: instruction
    }];

    if (this.memory.length > 10) {
      this.memory = await this.summaryHistory(this.memory)
    }

    this.memory.push({
      role: 'user',
      content: message.content
    });

    if (message.mentions && message.mentions.length > 0) {
      // let other agent do this work
      const mentions = message.mentions;
      let allMsg = '';
      let lastReply = null;
      for (let i = 0; i < mentions.length; i++) {
        const agentName = mentions[i];
        const agent = plugins.find(p => p.action.toLowerCase() === agentName.toLowerCase());
        if (!agent) {
          continue;
        }
        let nextMessage = message;
        if (lastReply) {
          nextMessage = lastReply ? lastReply.content + '\n' + message.content : message.content;
        }
        if (typeof nextMessage.content === 'string' && nextMessage.content.includes('@')) {
          nextMessage.mentions = extractMentions(nextMessage.content);
          nextMessage.content = removeMentions(nextMessage.content);
        }
        setTyping(true)
        const msg = await agent.chatWithAgent(nextMessage);
        // appendMsg(msg);
        if (!msg) {
          continue;
        }
        lastReply = msg;
        allMsg += removeMentions(msg.content) + '\n';
      }
      if (allMsg) {
        this.memory.push({
          role: 'assistant',
          content: allMsg
        })
        return this.buildChatMessage(allMsg, 'text', message.from.name)
      } else {
        return;
      }
    }

    if (message.type == 'parts') {
      if (message.files.some(p => p.name.includes('png') || p.name.includes('jpg') || p.name.includes('jpeg'))) {
        const agent = plugins.find(p => p.action === 'vision');
        const msg = await agent.onReceive(message);
        return msg;
      }
    }
    // const msgs: any = this.buildContextMessage(message.content);
    const { tools, toolMap } = this.buildAllTools();
    let resMsg = this.buildChatMessage('', 'text');

    let isAppend = false;
    let loopCount = 20;
    // eslint-disable-next-line no-constant-condition
    // use steam to request
    const stream = true;
    // if api dos not support stream,use this var to know if it is stream
    let isStream = false;
    while (--loopCount > 0) {
      setTyping(true)
      const result = await chat({
        messages: context.concat(this.memory),
        temperature: 0.7,
        // functions,
        tools,
        stream
      }, (done: boolean, text: string) => {
        isStream = true;
        if (text.startsWith('{')) {
          return;
        }
        if (!isAppend) {
          resMsg.content = text;
          appendMsg(resMsg);
          isAppend = true;
        } else {
          resMsg.content = text;
          updateMsg(resMsg._id, resMsg)
        }
        if (done) {
          this.memory.push({
            role: 'assistant',
            content: text
          })
          isAppend = false;
          resMsg = this.buildChatMessage('', 'text');
        }
      });

      if (!stream) {
        if (result.content) {
          if ((!result.tool_calls || result.tool_calls.length === 0)) {
            this.memory.push({ role: 'assistant', content: result.content })
            return this.buildChatMessage(result.content);
          } else {
            await this.handleToolCall(message, result, toolMap, dataContext)
          }

        } else if (result.tool_calls && result.tool_calls.length > 0) {
          await this.handleToolCall(message, result, toolMap, dataContext)
        } else {
          break;
        }
      } else {
        if (result.content) {
          if (!isStream) {
            if ((!result.tool_calls || result.tool_calls.length === 0)) {
              this.memory.push({ role: 'assistant', content: result.content })
              return this.buildChatMessage(result.content);
            } else {
              await this.handleToolCall(message, result, toolMap, dataContext)
            }
          }
        } else if (result.tool_calls && result.tool_calls.length > 0) {
          await this.handleToolCall(message, result, toolMap, dataContext)
        } else {
          break;
        }
      }
    }
    if (loopCount <= 0) {
      console.log('loopCount', loopCount)
      return this.buildChatMessage(`Sorry, I can't find the answer to your question. Please try again.`);
    }
  }
}
export default new Main();
