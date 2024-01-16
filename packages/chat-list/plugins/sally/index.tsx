import { QuickReplyItemProps } from "@chatui/core";
import { ChatPluginBase, IChatPlugin, IModelConfig } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
import { parseNextTask } from "./util";
import { IMessageBody, LlmModel, ToolFunction } from "chat-list/types/chat";
import { buildPluginFunctions, buildPluginTools } from "chat-list/service/chat";
import { search } from "chat-list/service/search";
import introduce from './promps/introduce.md'
import instruction from './promps/instruction.md'
// import { tools, toolMap } from 'chat-list/tools/sheet'
import { buildChatMessage } from "chat-list/utils";
import { getSheetDataInMarkdown, getSheetInfo, getValues } from "chat-list/service/sheet";
import CardFormulaInfo from "chat-list/components/card-sheet-info";
import React from "react";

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
    },
    maxSize: 2 * 1014 * 1024,
    maxFiles: 1,
    multiple: false,
  };
  quickReplies = () => {
    return [] as QuickReplyItemProps[];
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  conversationMemory: IMessageBody[] = [];
  currentTask: { name: string, requirement: string };
  step = 0;
  nextTask = async () => {
    const { content } = awaitchat({ messages: this.conversationMemory, temperature: 0.8 });
    const tasks = parseNextTask(content);
    if (tasks && tasks.length > 0) {
      this.currentTask = tasks[0];
      console.log('task', this.currentTask.name, this.currentTask.requirement);
      this.conversationMemory.push({
        role: 'assistant',
        content: content
      })
      const newMsg = this.buildChatMessage(this.currentTask.requirement, 'text', this.currentTask.name);
      this.sendMsg(newMsg);
    } else {
      this.currentTask = null;
      this.conversationMemory = [];
      this.sendMsg(this.buildChatMessage('Done', 'text'));
    }
  }
  buildContextMessage = () => {
    const { messages } = this.context;
    const context = [{
      role: 'system',
      content: this.instruction
    }];
    const msgs = messages.filter(p => p.content && typeof p.content == 'string').map((p) => {
      // if (p.content.length < 500) {
      //   return {
      //     role: p.role,
      //     content: p.content
      //   }
      // }
      // const result = search(keyword, p.content);
      return {
        role: p.role,
        content: p.content
      };
    });
    return context.concat(msgs).slice(-10);
  };
  buildAgentTools() {
    const { plugins } = this.context;
    const exclude = ['sally', 'vision'];
    const tools: ToolFunction[] = plugins.filter(p => !exclude.includes(p.action)).map((plg) => {
      return {
        type: 'function',
        function: {
          name: plg.action,
          description: plg.instruction,
          parameters: {
            "type": "object",
            "properties": {
              "content": {
                "type": "string",
                "description": `User input message`
              },
            },
            "required": ['content']
          }
        }
      }
    })
    return tools;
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
  onReceive = async (message: IChatMessage) => {
    const { setTyping, plugin, plugins, chat, appendMsg, updateMsg, dataAsContext } = this.context;
    const text = message.content as string;
    // no plugin ,chat with GPT
    setTyping(true);

    if (!message.text) {
      return;
    }

    const context: IMessageBody[] = [{
      role: 'system',
      content: this.instruction
    }]

    if (this.memory.length > 5) {
      this.memory = await this.summaryHistory(this.memory)
    }

    this.memory.push({
      role: 'user',
      content: message.content
    })
    if (message.mentions && message.mentions.length > 0) {
      // let other agent do this work
      const agentName = message.mentions[0];
      const agent = plugins.find(p => p.action === agentName);
      const msg: any = await agent.onReceive(message);
      this.memory.push({
        role: 'assistant',
        content: msg.content
      })
      return msg;
    }

    // const msgs: any = this.buildContextMessage(message.content);
    const tools = this.buildAgentTools();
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
        tools,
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
          this.memory.push({
            role: 'assistant',
            content: result.content
          })
          return this.buildChatMessage(result.content);
        } else {
          this.memory.push({
            role: 'assistant',
            content: result.content,
            tool_calls: result.tool_calls
          })
        }
      }

      if (result.tool_calls && result.tool_calls.length > 0) {
        for (let i = 0; i < result.tool_calls.length; i++) {
          const tool_cal = result.tool_calls[i];
          const name = tool_cal.function.name;
          const content = JSON.parse(tool_cal.function.arguments)?.content || text;

          const agent = plugins.find(p => p.action == name);

          appendMsg(this.buildChatMessage(content, 'text', agent.action, 'assistant',));
          try {
            const agentReply: any = await agent.onReceive(this.buildChatMessage(content, 'text', agent.action, 'assistant',))
            console.log(agent.action, agentReply)
            appendMsg(agentReply);
            this.memory.push({
              "tool_call_id": tool_cal.id,
              "role": "tool",
              "name": name,
              "content": 'Task execution succeeded',
            })
          } catch (e) {
            this.memory.push({
              "tool_call_id": tool_cal.id,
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
