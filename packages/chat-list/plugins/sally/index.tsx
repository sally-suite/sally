import { QuickReplyItemProps } from "@chatui/core";
import { ChatPluginBase, IChatPlugin, IModelConfig } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
import { parseNextTask } from "./util";
import { IMessageBody, LlmModel, ToolFunctinCall, ToolFunction } from "chat-list/types/chat";
import { buildPluginFunctions, buildPluginTools } from "chat-list/service/chat";
import { search } from "chat-list/service/search";
import introduce from './promps/introduce.md'
import instruction from './promps/instruction.md'
// import { tools, toolMap } from 'chat-list/tools/sheet'
import { buildChatMessage, extractMentions, removeMentions } from "chat-list/utils";
import { getSheetDataInMarkdown, getSheetInfo, getValues } from "chat-list/service/sheet";
import CardFormulaInfo from "chat-list/components/card-sheet-info";
import React from "react";
import { tools } from 'chat-list/tools/sheet'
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
  placeholder = "Chat with me Or @ agent to help you.";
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
    // return [] as QuickReplyItemProps[];
    return [
      {
        code: 'setting',
        name: 'Data Context',
      },
      {
        code: 'coder',
        name: 'Coder'
      },
      {
        code: 'function',
        name: 'Function'
      },
      {
        code: 'vision',
        name: 'Vision'
      },
      {
        code: 'translate',
        name: 'Translate'
      }
    ]
  };
  onQuickReply = (item: QuickReplyItemProps) => {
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
    } else if (item.code === 'coder') {
      const plg = plugins.find(p => p.action == 'coder');
      setPlugin(plg)
    } else if (item.code === 'function') {
      const plg = plugins.find(p => p.action == 'function');
      setPlugin(plg)
    } else if (item.code === 'vision') {
      const plg = plugins.find(p => p.action == 'vision');
      setPlugin(plg)
    } else if (item.code === 'translate') {
      const plg = plugins.find(p => p.action == 'translate');
      setPlugin(plg)
    }

  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  conversationMemory: IMessageBody[] = [];
  currentTask: { name: string, requirement: string };
  step = 0;
  buildAgentTools() {
    const { plugins } = this.context;
    const exclude = ['sally'];
    const toolList = plugins.filter(p => !exclude.includes(p.action));
    const agents: ToolFunction[] = toolList.map((plg) => {
      return {
        type: 'function',
        function: {
          name: plg.action,
          description: plg.description,
          parameters: {
            "type": "object",
            "properties": {
              "content": {
                "type": "string",
                "description": plg.placeholder
              },
            },
            "required": ['content']
          }
        }
      }
    });
    const agentMap = toolList.reduce((acc, tool) => {
      if (tool.action) {
        acc[tool.action] = tool;
      }
      return acc;
    }, {} as Record<string, any>);
    const { tools, toolMap } = this.buildTools();
    return {
      agents,
      agentMap,
      tools,
      toolMap
    };
  }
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
  tools = tools;
  handleTools = async (tool_call: ToolFunctinCall, toolMap: any, dataContext: any) => {
    const args = JSON.parse(tool_call.function.arguments);
    const name = tool_call.function.name;

    const res = await toolMap[name]({
      ...args,
      from: {
        name: this.action
      },
      context: dataContext
    });
    return res;

  }
  handleAgents = async (message: IChatMessage, tool_call: ToolFunctinCall, agentMap: any,) => {
    const { text } = message;
    const { setTyping, plugin, plugins, chat, appendMsg, updateMsg, dataAsContext } = this.context;

    const name = tool_call.function.name;
    const content = JSON.parse(tool_call.function.arguments)?.content || text;

    // const agent = plugins.find(p => p.action == name);
    const agent = agentMap[name];

    appendMsg(this.buildChatMessage(content, 'text', agent.action, 'assistant',));

    let nextMessage = this.buildChatMessage(content, 'text', agent.action, 'assistant',)
    if (message.type == 'parts') {
      nextMessage = this.buildChatMessage({ text: content, fileList: message.files } as any, 'parts', agent.action, 'assistant',)
    }
    const agentReply: any = await agent.onReceive(nextMessage)
    // console.log(agent.action, agentReply)
    appendMsg(agentReply);
    // this.memory.push({
    //   "tool_call_id": tool_call.id,
    //   "role": "tool",
    //   "name": name,
    //   "content": agentReply.content,
    // })
    return agentReply.content;
  }
  onReceive = async (message: IChatMessage) => {
    const { setTyping, plugin, plugins, chat, appendMsg, updateMsg, dataAsContext } = this.context;
    const text = message.content as string;
    // no plugin ,chat with GPT
    setTyping(true);

    if (!message.text) {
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

    if (this.memory.length > 5) {
      this.memory = await this.summaryHistory(this.memory)
    }

    this.memory.push({
      role: 'user',
      content: message.content
    })
    if (message.mentions && message.mentions.length > 0) {
      // let other agent do this work
      const mentions = message.mentions;
      let allMsg = '';
      let lastReply = null;
      for (let i = 0; i < mentions.length; i++) {
        const agentName = mentions[i];
        const agent = plugins.find(p => p.action === agentName);
        let nextMessage = message;
        if (lastReply) {
          nextMessage = lastReply ? lastReply.content + '\n' + message.content : message.content;
        }
        if (typeof nextMessage.content === 'string' && nextMessage.content.includes('@')) {
          nextMessage.mentions = extractMentions(nextMessage.content);
          nextMessage.content = removeMentions(nextMessage.content);
        }
        const msg = await agent.onReceive(nextMessage);
        // appendMsg(msg);
        lastReply = msg;
        allMsg += removeMentions(msg.content) + '\n';
      }
      this.memory.push({
        role: 'assistant',
        content: allMsg
      })

      return this.buildChatMessage(allMsg, 'text', message.from.name)
    }

    // const msgs: any = this.buildContextMessage(message.content);
    const { tools, toolMap, agents, agentMap } = this.buildAgentTools();
    const resMsg = this.buildChatMessage('', 'text');

    let isAppend = false;
    let loopCount = 5;
    // eslint-disable-next-line no-constant-condition
    const stream = false;
    while (--loopCount > 0) {
      const result = await chat({
        messages: context.concat(this.memory),
        temperature: 0.7,
        // functions,
        tools: tools.concat(agents),
        stream
      }, (done: boolean, text: string) => {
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
        console.log(done, text)
        if (done) {
          this.memory.push({
            role: 'assistant',
            content: text
          })
        }
      });

      if (typeof result !== 'object') {
        break;
      }
      if (!stream) {

        if (result.content) {
          this.memory.push({ role: 'assistant', content: result.content })
          return this.buildChatMessage(result.content);
        } else {
          this.memory.push({ role: 'assistant', content: result.content, tool_calls: result.tool_calls })
        }
      }

      if (result.tool_calls && result.tool_calls.length > 0) {
        for (let i = 0; i < result.tool_calls.length; i++) {
          const tool_call = result.tool_calls[i];
          const name = tool_call.function.name;
          try {
            let res;
            if (toolMap[name]) {
              res = await this.handleTools(tool_call, toolMap, dataContext)
            }
            if (agentMap[name]) {
              res = await this.handleAgents(message, tool_call, agentMap)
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
    }
    if (loopCount <= 0) {
      console.log('loopCount', loopCount)
      return this.buildChatMessage(`Sorry, I can't find the answer to your question. Please try again.`);
    }
  }
}
export default new Main();
